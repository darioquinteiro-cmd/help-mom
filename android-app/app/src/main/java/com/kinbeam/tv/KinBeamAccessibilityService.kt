package com.kinbeam.tv

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.content.Context
import android.content.Intent
import android.graphics.Path
import android.graphics.Rect
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import kotlin.math.abs

/**
 * Keeps listening to the owner's Firestore room in the background even when
 * the user presses Home or opens another app, and executes remote navigation
 * buttons across Fire TV / Google TV windows.
 */
class KinBeamAccessibilityService : AccessibilityService() {

    private val prefs by lazy { getSharedPreferences("kinbeam_tv", MODE_PRIVATE) }
    private val worker = Executors.newSingleThreadExecutor()
    private val uiHandler = Handler(Looper.getMainLooper())

    private var polling = false
    private var lastRoomCode = ""
    private var lastSeq = -1

    private val pollRunnable = object : Runnable {
        override fun run() {
            if (!polling) return
            val code = prefs.getString("roomCode", "") ?: ""
            if (code.length == 6 && code.all { it.isDigit() }) {
                if (code != lastRoomCode) {
                    lastRoomCode = code
                    lastSeq = -1
                }
                pollRoom(code)
            }
            uiHandler.postDelayed(this, 1000L)
        }
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
        polling = true
        uiHandler.removeCallbacks(pollRunnable)
        uiHandler.post(pollRunnable)
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        // No passive scraping or logging; only executes explicit caregiver commands.
    }

    override fun onInterrupt() {
        // Nothing to clean up.
    }

    override fun onDestroy() {
        polling = false
        uiHandler.removeCallbacks(pollRunnable)
        worker.shutdownNow()
        if (instance === this) {
            instance = null
        }
        super.onDestroy()
    }

    private fun pollRoom(code: String) {
        worker.execute {
            try {
                val conn = (URL(FIRESTORE_ROOM_BASE + code).openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 5000
                    readTimeout = 5000
                }
                if (conn.responseCode != 200) {
                    conn.disconnect()
                    return@execute
                }
                val body = conn.inputStream.bufferedReader().use { it.readText() }
                conn.disconnect()

                val fields = JSONObject(body).optJSONObject("fields") ?: return@execute
                val title = fields.optJSONObject("activeTitle")?.optString("stringValue", "") ?: ""
                val url = fields.optJSONObject("activeUrl")?.optString("stringValue", "") ?: ""

                val cmdFields = fields.optJSONObject("remoteCmd")
                    ?.optJSONObject("mapValue")
                    ?.optJSONObject("fields")
                val seqStr = cmdFields?.optJSONObject("seq")?.optString("integerValue", "-1") ?: "-1"
                val seq = seqStr.toIntOrNull() ?: -1
                val action = cmdFields?.optJSONObject("action")?.optString("stringValue", "NONE") ?: "NONE"

                uiHandler.post {
                    if (lastSeq == -1) {
                        lastSeq = seq
                    } else if (seq > lastSeq) {
                        lastSeq = seq
                        if (action == "OPEN_APK" && url.startsWith("https://")) {
                            val openIntent = Intent(this, MainActivity::class.java).apply {
                                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                                putExtra("autoDownload", true)
                                putExtra("apkUrl", url)
                                putExtra("apkTitle", title)
                            }
                            startActivity(openIntent)
                        } else {
                            executeAction(action)
                        }
                    }
                }
            } catch (_: Exception) {
                // Ignore transient network errors and retry on next tick.
            }
        }
    }

    fun executeAction(action: String) {
        val audio = getSystemService(Context.AUDIO_SERVICE) as AudioManager
        when (action) {
            "BACK" -> performGlobalAction(GLOBAL_ACTION_BACK)
            "HOME" -> performGlobalAction(GLOBAL_ACTION_HOME)
            "VOL_UP" -> audio.adjustStreamVolume(
                AudioManager.STREAM_MUSIC,
                AudioManager.ADJUST_RAISE,
                AudioManager.FLAG_SHOW_UI
            )
            "VOL_DOWN" -> audio.adjustStreamVolume(
                AudioManager.STREAM_MUSIC,
                AudioManager.ADJUST_LOWER,
                AudioManager.FLAG_SHOW_UI
            )
            "MUTE" -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    audio.adjustStreamVolume(
                        AudioManager.STREAM_MUSIC,
                        AudioManager.ADJUST_TOGGLE_MUTE,
                        AudioManager.FLAG_SHOW_UI
                    )
                }
            }
            "OK" -> clickFocusedNode()
            "UP" -> moveFocus(View.FOCUS_UP)
            "DOWN" -> moveFocus(View.FOCUS_DOWN)
            "LEFT" -> moveFocus(View.FOCUS_LEFT)
            "RIGHT" -> moveFocus(View.FOCUS_RIGHT)
        }
    }

    private fun findCurrentFocus(root: AccessibilityNodeInfo): AccessibilityNodeInfo? {
        return root.findFocus(AccessibilityNodeInfo.FOCUS_INPUT)
            ?: root.findFocus(AccessibilityNodeInfo.FOCUS_ACCESSIBILITY)
    }

    private fun collectFocusableNodes(node: AccessibilityNodeInfo?, out: MutableList<AccessibilityNodeInfo>) {
        if (node == null) return
        if (node.isVisibleToUser && (node.isFocusable || node.isClickable)) {
            val rect = Rect()
            node.getBoundsInScreen(rect)
            if (rect.width() > 0 && rect.height() > 0) {
                out.add(node)
            }
        }
        val count = node.childCount
        for (i in 0 until count) {
            collectFocusableNodes(node.getChild(i), out)
        }
    }

    private fun focusNode(node: AccessibilityNodeInfo) {
        node.performAction(AccessibilityNodeInfo.ACTION_FOCUS)
        node.performAction(AccessibilityNodeInfo.ACTION_ACCESSIBILITY_FOCUS)
    }

    private fun clickFocusedNode() {
        val root = rootInActiveWindow ?: return
        val focused = findCurrentFocus(root)
        if (focused != null) {
            if (focused.isClickable && focused.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                return
            }
            var current = focused.parent
            while (current != null) {
                if (current.isClickable && current.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                    return
                }
                current = current.parent
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                val rect = Rect()
                focused.getBoundsInScreen(rect)
                if (rect.width() > 0 && rect.height() > 0) {
                    tapPoint(rect.exactCenterX(), rect.exactCenterY())
                }
            }
        }
    }

    private fun tapPoint(x: Float, y: Float) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) return
        val path = Path().apply { moveTo(x, y) }
        val stroke = GestureDescription.StrokeDescription(path, 0L, 60L)
        val gesture = GestureDescription.Builder().addStroke(stroke).build()
        dispatchGesture(gesture, null, null)
    }

    private fun moveFocus(direction: Int) {
        val root = rootInActiveWindow ?: return
        val focused = findCurrentFocus(root)

        if (focused != null) {
            val direct = focused.focusSearch(direction)
            if (direct != null && direct != focused) {
                focusNode(direct)
                return
            }
        }

        val candidates = mutableListOf<AccessibilityNodeInfo>()
        collectFocusableNodes(root, candidates)
        if (candidates.isEmpty()) return

        if (focused == null) {
            focusNode(candidates.first())
            return
        }

        val fromRect = Rect()
        focused.getBoundsInScreen(fromRect)
        val fcx = fromRect.exactCenterX()
        val fcy = fromRect.exactCenterY()

        var bestNode: AccessibilityNodeInfo? = null
        var bestScore = Float.MAX_VALUE
        val candidateRect = Rect()

        for (node in candidates) {
            if (node == focused) continue
            node.getBoundsInScreen(candidateRect)
            val cx = candidateRect.exactCenterX()
            val cy = candidateRect.exactCenterY()
            val dx = cx - fcx
            val dy = cy - fcy

            val valid = when (direction) {
                View.FOCUS_UP -> dy < -8f
                View.FOCUS_DOWN -> dy > 8f
                View.FOCUS_LEFT -> dx < -8f
                View.FOCUS_RIGHT -> dx > 8f
                else -> false
            }
            if (!valid) continue

            val score = when (direction) {
                View.FOCUS_UP, View.FOCUS_DOWN -> abs(dy) + abs(dx) * 2.2f
                View.FOCUS_LEFT, View.FOCUS_RIGHT -> abs(dx) + abs(dy) * 2.2f
                else -> Float.MAX_VALUE
            }
            if (score < bestScore) {
                bestScore = score
                bestNode = node
            }
        }

        if (bestNode != null) {
            focusNode(bestNode)
        }
    }

    companion object {
        const val FIRESTORE_ROOM_BASE =
            "https://firestore.googleapis.com/v1/projects/spherical-upgrade-d3x0l/databases/ai-studio-b8bc3be2-4691-46a7-986b-2f1bb27cd9ab/documents/tvRooms/"

        @Volatile
        var instance: KinBeamAccessibilityService? = null
    }
}
