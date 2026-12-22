package com.kinbeam.tv

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.media.AudioManager
import android.os.Build
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

/**
 * Executes owner-authenticated remote buttons sent from KinBeam PC Side
 * over Firebase Firestore across completely different networks.
 */
class KinBeamAccessibilityService : AccessibilityService() {

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        // No passive scraping or logging; only executes explicit caregiver commands.
    }

    override fun onInterrupt() {
        // Nothing to clean up.
    }

    override fun onDestroy() {
        if (instance === this) {
            instance = null
        }
        super.onDestroy()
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
            "UP" -> moveFocus(AccessibilityNodeInfo.FOCUS_UP)
            "DOWN" -> moveFocus(AccessibilityNodeInfo.FOCUS_DOWN)
            "LEFT" -> moveFocus(AccessibilityNodeInfo.FOCUS_LEFT)
            "RIGHT" -> moveFocus(AccessibilityNodeInfo.FOCUS_RIGHT)
        }
    }

    private fun clickFocusedNode() {
        val root = rootInActiveWindow ?: return
        val focused = root.findFocus(AccessibilityNodeInfo.FOCUS_INPUT)
            ?: root.findFocus(AccessibilityNodeInfo.FOCUS_ACCESSIBILITY)
        if (focused != null && focused.isClickable) {
            focused.performAction(AccessibilityNodeInfo.ACTION_CLICK)
            return
        }
        var current = focused?.parent
        while (current != null) {
            if (current.isClickable) {
                current.performAction(AccessibilityNodeInfo.ACTION_CLICK)
                return
            }
            current = current.parent
        }
    }

    private fun moveFocus(direction: Int) {
        val root = rootInActiveWindow ?: return
        val focused = root.findFocus(AccessibilityNodeInfo.FOCUS_INPUT) ?: return
        val next = focused.focusSearch(direction)
        next?.performAction(AccessibilityNodeInfo.ACTION_FOCUS)
    }

    companion object {
        @Volatile
        var instance: KinBeamAccessibilityService? = null
    }
}
