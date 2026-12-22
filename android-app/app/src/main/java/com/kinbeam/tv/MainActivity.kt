package com.kinbeam.tv

import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.StateListDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.text.InputFilter
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/**
 * Native Fire TV 4K & Google TV receiver app.
 * Uses direct HTTPS reads to Firebase Firestore (no Google Play Services required)
 * and bright D-pad focus outlines so every button is unmistakable with a TV remote.
 */
class MainActivity : AppCompatActivity() {

    private val firestoreRoomBase = KinBeamAccessibilityService.FIRESTORE_ROOM_BASE

    private val prefs by lazy { getSharedPreferences("kinbeam_tv", MODE_PRIVATE) }
    private val worker = Executors.newSingleThreadExecutor()
    private val uiHandler = Handler(Looper.getMainLooper())

    private lateinit var codeInput: EditText
    private lateinit var connectBtn: Button
    private lateinit var statusText: TextView
    private lateinit var messageText: TextView
    private lateinit var appTitleText: TextView
    private lateinit var downloadBtn: Button
    private lateinit var accessBtn: Button
    private lateinit var hintText: TextView

    private var activeRoomCode: String = ""
    private var queuedUrl: String = ""
    private var queuedTitle: String = ""
    private var lastSeq: Int = -1
    private var polling = false

    private val pollRunnable = object : Runnable {
        override fun run() {
            if (!polling || activeRoomCode.length != 6) return
            fetchRoomState(activeRoomCode)
            uiHandler.postDelayed(this, 2500L)
        }
    }

    private fun dp(value: Int): Int {
        return (value * resources.displayMetrics.density).toInt()
    }

    /**
     * Builds a high-contrast TV focus drawable so the currently selected button
     * always has a thick white/blue outline and bright highlight on Fire TV / Google TV.
     */
    private fun makeTvButtonBg(normalColor: String, focusedColor: String, borderColor: String = "#FFFFFF"): StateListDrawable {
        val focused = GradientDrawable().apply {
            setColor(Color.parseColor(focusedColor))
            cornerRadius = dp(12).toFloat()
            setStroke(dp(4), Color.parseColor(borderColor))
        }
        val normal = GradientDrawable().apply {
            setColor(Color.parseColor(normalColor))
            cornerRadius = dp(12).toFloat()
            setStroke(dp(2), Color.parseColor("#33FFFFFF"))
        }
        return StateListDrawable().apply {
            addState(intArrayOf(android.R.attr.state_focused), focused)
            addState(intArrayOf(android.R.attr.state_selected), focused)
            addState(intArrayOf(android.R.attr.state_pressed), focused)
            addState(intArrayOf(), normal)
        }
    }

    private fun makeInputBg(): StateListDrawable {
        val focused = GradientDrawable().apply {
            setColor(Color.parseColor("#1E293B"))
            cornerRadius = dp(12).toFloat()
            setStroke(dp(4), Color.parseColor("#38BDF8"))
        }
        val normal = GradientDrawable().apply {
            setColor(Color.parseColor("#1E293B"))
            cornerRadius = dp(12).toFloat()
            setStroke(dp(2), Color.parseColor("#475569"))
        }
        return StateListDrawable().apply {
            addState(intArrayOf(android.R.attr.state_focused), focused)
            addState(intArrayOf(), normal)
        }
    }

    private fun attachFocusScale(view: View) {
        view.setOnFocusChangeListener { v, hasFocus ->
            val scale = if (hasFocus) 1.07f else 1.0f
            v.animate().scaleX(scale).scaleY(scale).setDuration(120).start()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val scroll = ScrollView(this).apply {
            setBackgroundColor(Color.parseColor("#0F172A"))
            isFillViewport = true
        }

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#0F172A"))
            setPadding(dp(40), dp(28), dp(40), dp(28))
            gravity = Gravity.CENTER_HORIZONTAL
        }

        val logoView = ImageView(this).apply {
            setImageResource(R.drawable.tv_banner)
            scaleType = ImageView.ScaleType.FIT_CENTER
        }
        val logoParams = LinearLayout.LayoutParams(dp(220), dp(96)).apply {
            bottomMargin = dp(4)
        }
        root.addView(logoView, logoParams)

        val heading = TextView(this).apply {
            text = "Global Com Link"
            textSize = 28f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.WHITE)
        }
        root.addView(heading)

        statusText = TextView(this).apply {
            text = "Enter the 6-digit code from your PC Side"
            textSize = 18f
            setTextColor(Color.parseColor("#38BDF8"))
            gravity = Gravity.CENTER
            setPadding(0, dp(8), 0, dp(18))
        }
        root.addView(statusText)

        val codeRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
        }

        codeInput = EditText(this).apply {
            hint = "6-digit code"
            textSize = 24f
            typeface = Typeface.MONOSPACE
            setTextColor(Color.WHITE)
            setHintTextColor(Color.parseColor("#94A3B8"))
            background = makeInputBg()
            setPadding(dp(24), dp(14), dp(24), dp(14))
            inputType = InputType.TYPE_CLASS_NUMBER
            filters = arrayOf(InputFilter.LengthFilter(6))
            minWidth = dp(210)
            gravity = Gravity.CENTER
            isFocusable = true
            isFocusableInTouchMode = true
        }
        attachFocusScale(codeInput)
        codeRow.addView(codeInput)

        connectBtn = Button(this).apply {
            text = "Connect"
            textSize = 18f
            isAllCaps = false
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.WHITE)
            background = makeTvButtonBg("#2563EB", "#3B82F6", "#FFFFFF")
            setPadding(dp(28), dp(14), dp(28), dp(14))
            isFocusable = true
            setOnClickListener {
                val entered = codeInput.text.toString().trim()
                if (entered.length == 6 && entered.all { it.isDigit() }) {
                    activeRoomCode = entered
                    lastSeq = -1
                    prefs.edit().putString("roomCode", entered).apply()
                    statusText.text = "Connected to room $entered"
                    startPolling()
                } else {
                    statusText.text = "Please type all 6 numbers."
                }
            }
        }
        attachFocusScale(connectBtn)
        val btnParams = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply { leftMargin = dp(18) }
        codeRow.addView(connectBtn, btnParams)
        root.addView(codeRow)

        messageText = TextView(this).apply {
            text = ""
            textSize = 24f
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
            setPadding(0, dp(24), 0, dp(10))
        }
        root.addView(messageText)

        appTitleText = TextView(this).apply {
            text = ""
            textSize = 24f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor("#E2E8F0"))
            gravity = Gravity.CENTER
            setPadding(0, dp(8), 0, dp(14))
        }
        root.addView(appTitleText)

        downloadBtn = Button(this).apply {
            text = "Download & Install App"
            textSize = 20f
            isAllCaps = false
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.WHITE)
            background = makeTvButtonBg("#16A34A", "#22C55E", "#FFFFFF")
            setPadding(dp(34), dp(18), dp(34), dp(18))
            isFocusable = true
            visibility = View.GONE
            setOnClickListener {
                if (queuedUrl.startsWith("https://")) {
                    downloadAndInstallApk(queuedUrl, queuedTitle)
                }
            }
        }
        attachFocusScale(downloadBtn)
        root.addView(downloadBtn)

        accessBtn = Button(this).apply {
            text = "Enable Remote Button Control"
            textSize = 16f
            isAllCaps = false
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.WHITE)
            background = makeTvButtonBg("#334155", "#475569", "#38BDF8")
            setPadding(dp(28), dp(14), dp(28), dp(14))
            isFocusable = true
            setOnClickListener {
                try {
                    startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
                } catch (_: Exception) {
                    statusText.text = "Open Fire TV Settings → Accessibility manually."
                }
            }
        }
        attachFocusScale(accessBtn)
        val accessParams = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply { topMargin = dp(24) }
        root.addView(accessBtn, accessParams)

        hintText = TextView(this).apply {
            text = "Use your TV remote arrows — the selected box glows bright white/blue."
            textSize = 14f
            setTextColor(Color.parseColor("#94A3B8"))
            gravity = Gravity.CENTER
            setPadding(0, dp(18), 0, 0)
        }
        root.addView(hintText)

        scroll.addView(root)
        setContentView(scroll)

        val saved = prefs.getString("roomCode", "") ?: ""
        if (saved.length == 6) {
            activeRoomCode = saved
            codeInput.setText(saved)
            statusText.text = "Listening on room $saved"
            connectBtn.requestFocus()
            startPolling()
        } else {
            codeInput.requestFocus()
        }
        handleAutoDownloadIntent(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleAutoDownloadIntent(intent)
    }

    private fun handleAutoDownloadIntent(src: Intent?) {
        if (src == null || !src.getBooleanExtra("autoDownload", false)) return
        val apkUrl = src.getStringExtra("apkUrl") ?: ""
        val apkTitle = src.getStringExtra("apkTitle") ?: ""
        src.removeExtra("autoDownload")
        if (apkUrl.startsWith("https://")) {
            queuedUrl = apkUrl
            queuedTitle = apkTitle
            downloadAndInstallApk(apkUrl, apkTitle)
        }
    }

    override fun onResume() {
        super.onResume()
        val enabled = KinBeamAccessibilityService.instance != null
        accessBtn.text = if (enabled) {
            "Remote Button Control: ON"
        } else {
            "Enable Remote Button Control"
        }
        if (activeRoomCode.length == 6) {
            startPolling()
        }
    }

    override fun onDestroy() {
        polling = false
        uiHandler.removeCallbacks(pollRunnable)
        worker.shutdownNow()
        super.onDestroy()
    }

    private fun startPolling() {
        polling = true
        uiHandler.removeCallbacks(pollRunnable)
        uiHandler.post(pollRunnable)
    }

    private fun fetchRoomState(code: String) {
        worker.execute {
            try {
                val conn = (URL(firestoreRoomBase + code).openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 7000
                    readTimeout = 7000
                }
                val httpCode = conn.responseCode
                if (httpCode != 200) {
                    uiHandler.post {
                        statusText.text = if (httpCode == 404) {
                            "Room $code not found yet."
                        } else {
                            "Waiting for connection ($httpCode)..."
                        }
                    }
                    conn.disconnect()
                    return@execute
                }

                val body = conn.inputStream.bufferedReader().use { it.readText() }
                conn.disconnect()

                val json = JSONObject(body)
                val fields = json.optJSONObject("fields") ?: return@execute
                val msg = fields.optJSONObject("caregiverMessage")?.optString("stringValue", "") ?: ""
                val title = fields.optJSONObject("activeTitle")?.optString("stringValue", "") ?: ""
                val url = fields.optJSONObject("activeUrl")?.optString("stringValue", "") ?: ""

                val cmdFields = fields.optJSONObject("remoteCmd")
                    ?.optJSONObject("mapValue")
                    ?.optJSONObject("fields")
                val seqStr = cmdFields?.optJSONObject("seq")?.optString("integerValue", "-1") ?: "-1"
                val seq = seqStr.toIntOrNull() ?: -1
                val action = cmdFields?.optJSONObject("action")?.optString("stringValue", "NONE") ?: "NONE"

                uiHandler.post {
                    statusText.text = "Connected (Room $code)"
                    messageText.text = if (msg.isNotEmpty()) "“$msg”" else ""
                    queuedTitle = title
                    queuedUrl = url
                    if (title.isNotEmpty() && url.startsWith("https://")) {
                        appTitleText.text = "Ready: $title"
                        downloadBtn.visibility = View.VISIBLE
                    } else {
                        appTitleText.text = "No app waiting right now"
                        downloadBtn.visibility = View.GONE
                    }

                    if (lastSeq == -1) {
                        lastSeq = seq
                    } else if (seq > lastSeq) {
                        lastSeq = seq
                        // When Accessibility Service is active, it owns background polling & command execution
                        // so every button press executes exactly once across Home and other apps.
                        if (KinBeamAccessibilityService.instance == null && action == "OPEN_APK" && url.startsWith("https://")) {
                            downloadAndInstallApk(url, title)
                        }
                    }
                }
            } catch (_: Exception) {
                uiHandler.post {
                    statusText.text = "Checking internet connection..."
                }
            }
        }
    }

    private fun downloadAndInstallApk(apkUrl: String, label: String) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packageManager.canRequestPackageInstalls()) {
            statusText.text = "Allow Unknown Apps for Global Com Link first."
            try {
                val permIntent = Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:$packageName")
                )
                startActivity(permIntent)
            } catch (_: Exception) {
                statusText.text = "Turn on Install Unknown Apps for Global Com Link in Settings."
            }
            return
        }

        statusText.text = "Downloading ${if (label.isNotEmpty()) label else "app"}..."
        worker.execute {
            try {
                val apkDir = File(cacheDir, "apks").apply { mkdirs() }
                val outFile = File(apkDir, "queued.apk")

                var currentUrl = apkUrl
                var conn: HttpURLConnection? = null
                for (redirect in 0..5) {
                    val next = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                        instanceFollowRedirects = true
                        connectTimeout = 15000
                        readTimeout = 30000
                    }
                    val code = next.responseCode
                    if (code in 300..399) {
                        val loc = next.getHeaderField("Location")
                        next.disconnect()
                        if (loc != null && loc.startsWith("https://")) {
                            currentUrl = loc
                            continue
                        }
                    }
                    conn = next
                    break
                }

                if (conn == null || conn.responseCode != 200) {
                    uiHandler.post {
                        statusText.text = "Download failed. Make sure it is a direct .apk link."
                    }
                    return@execute
                }

                val total = conn.getHeaderField("Content-Length")?.toLongOrNull() ?: -1L
                var copied = 0L
                conn.inputStream.use { input ->
                    FileOutputStream(outFile).use { output ->
                        val buf = ByteArray(16 * 1024)
                        var read: Int
                        var lastPct = -1
                        while (input.read(buf).also { read = it } != -1) {
                            output.write(buf, 0, read)
                            copied += read
                            if (total > 0) {
                                val pct = ((copied * 100L) / total).toInt()
                                if (pct != lastPct && pct % 5 == 0) {
                                    lastPct = pct
                                    uiHandler.post {
                                        statusText.text = "Downloading... $pct%"
                                    }
                                }
                            }
                        }
                    }
                }
                conn.disconnect()

                // Verify APK magic bytes (ZIP header "PK") so we never pass an HTML page to installer.
                val magic = ByteArray(2)
                outFile.inputStream().use { it.read(magic) }
                if (magic[0] != 0x50.toByte() || magic[1] != 0x4B.toByte()) {
                    outFile.delete()
                    uiHandler.post {
                        statusText.text = "That link is a web page, not a real .apk file."
                    }
                    return@execute
                }

                val contentUri = FileProvider.getUriForFile(
                    this,
                    "$packageName.fileprovider",
                    outFile
                )
                val installIntent = Intent(Intent.ACTION_VIEW).apply {
                    setDataAndType(contentUri, "application/vnd.android.package-archive")
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                uiHandler.post {
                    statusText.text = "Opening installer — press OK on Install"
                    startActivity(installIntent)
                }
            } catch (_: Exception) {
                uiHandler.post {
                    statusText.text = "Could not download file. Check the URL and Wi-Fi."
                }
            }
        }
    }
}
