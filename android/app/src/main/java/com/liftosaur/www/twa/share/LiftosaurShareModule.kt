package com.liftosaur.www.twa.share

import android.content.Intent
import android.net.Uri
import android.util.Base64
import androidx.core.content.FileProvider
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import java.io.BufferedReader
import java.io.File
import java.io.FileOutputStream
import java.io.InputStreamReader

import com.liftosaur.www.twa.specs.NativeLiftosaurShareSpec

class LiftosaurShareModule(reactContext: ReactApplicationContext) :
    NativeLiftosaurShareSpec(reactContext) {

    private val instagramPackage = "com.instagram.android"
    private val tiktokPackages = listOf("com.zhiliaoapp.musically", "com.ss.android.ugc.trill")

    private fun pathToFile(path: String): File? {
        val trimmed = if (path.startsWith("file://")) path.substring("file://".length) else path
        val file = File(trimmed)
        return if (file.exists()) file else null
    }

    private fun copyToShareCache(srcPath: String, fileName: String): Uri? {
        val cacheDir = File(reactApplicationContext.cacheDir, "shareimages").apply { mkdirs() }
        val dest = File(cacheDir, fileName)
        if (srcPath.startsWith("data:")) {
            val commaIdx = srcPath.indexOf(',')
            if (commaIdx < 0) return null
            val base64 = srcPath.substring(commaIdx + 1)
            val bytes = Base64.decode(base64, Base64.DEFAULT)
            FileOutputStream(dest).use { it.write(bytes) }
        } else {
            val src = pathToFile(srcPath) ?: return null
            src.inputStream().use { input ->
                FileOutputStream(dest).use { output -> input.copyTo(output) }
            }
        }
        val authority = "${reactApplicationContext.packageName}.shareprovider"
        return FileProvider.getUriForFile(reactApplicationContext, authority, dest)
    }

    // Was Instagram's com.instagram.share.ADD_TO_STORY, which requires a registered Meta app id in
    // source_application -- this fork shipped upstream Liftosaur's, so every story share was attributed
    // to their Meta app. A plain ACTION_SEND needs no id at all. The background is composed into the
    // image on the JS side now, rather than handed to Instagram as a separate layer.
    override fun shareToIGStory(workoutImagePath: String, backgroundImagePath: String?, promise: Promise) {
        try {
            val activity = currentActivity ?: run {
                promise.reject("no_activity", "No current activity")
                return
            }
            val uri = copyToShareCache(workoutImagePath, "workoutimage.png") ?: run {
                promise.reject("invalid_image", "Failed to read workout image")
                return
            }
            val share = Intent(Intent.ACTION_SEND).apply {
                setType("image/png")
                putExtra(Intent.EXTRA_STREAM, uri)
                setPackage(instagramPackage)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            activity.grantUriPermission(instagramPackage, uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
            activity.startActivity(share)
            promise.resolve(null)
        } catch (e: Exception) {
            promise.reject("share_failed", e.message ?: "Unknown error", e)
        }
    }

    override fun shareToIGFeed(workoutImagePath: String, promise: Promise) {
        try {
            val activity = currentActivity ?: run {
                promise.reject("no_activity", "No current activity")
                return
            }
            val uri = copyToShareCache(workoutImagePath, "workoutimage.png") ?: run {
                promise.reject("invalid_image", "Failed to read workout image")
                return
            }
            val share = Intent(Intent.ACTION_SEND).apply {
                setType("image/png")
                putExtra(Intent.EXTRA_STREAM, uri)
                setPackage(instagramPackage)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            activity.grantUriPermission(instagramPackage, uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
            activity.startActivity(share)
            promise.resolve(null)
        } catch (e: Exception) {
            promise.reject("share_failed", e.message ?: "Unknown error", e)
        }
    }

    override fun shareLog(promise: Promise) {
        try {
            val activity = currentActivity ?: run {
                promise.reject("no_activity", "No current activity")
                return
            }
            val logsDir = File(reactApplicationContext.cacheDir, "sharelogs").apply { mkdirs() }
            val logFile = File(logsDir, "liftosaur-logcat.log")
            val pid = android.os.Process.myPid().toString()
            val process = Runtime.getRuntime().exec(arrayOf("logcat", "-d", "-v", "threadtime", "--pid=$pid"))
            BufferedReader(InputStreamReader(process.inputStream)).use { reader ->
                FileOutputStream(logFile).use { out ->
                    reader.forEachLine { line ->
                        out.write((line + "\n").toByteArray(Charsets.UTF_8))
                    }
                }
            }
            val authority = "${reactApplicationContext.packageName}.shareprovider"
            val uri = FileProvider.getUriForFile(reactApplicationContext, authority, logFile)
            val intent = Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"
                putExtra(Intent.EXTRA_STREAM, uri)
                putExtra(Intent.EXTRA_SUBJECT, "Liftosaur logs")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            val chooser = Intent.createChooser(intent, "Share device logs").apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            activity.startActivity(chooser)
            promise.resolve(null)
        } catch (e: Exception) {
            promise.reject("share_log_failed", e.message ?: "Unknown error", e)
        }
    }

    // Plain ACTION_SEND instead of the ByteDance TikTok Open SDK. The SDK required a hardcoded client
    // key and a ByteDance-hosted maven repo, and linked closed-source code into the process for what
    // is ultimately just handing an image to another app.
    override fun shareToTiktok(workoutImagePath: String, promise: Promise) {
        try {
            val activity = currentActivity ?: run {
                promise.reject("no_activity", "No current activity")
                return
            }
            val uri = copyToShareCache(workoutImagePath, "workoutimage.png") ?: run {
                promise.reject("invalid_image", "Failed to read workout image")
                return
            }
            val target = tiktokPackages.firstOrNull { pkg ->
                try {
                    activity.packageManager.getPackageInfo(pkg, 0)
                    true
                } catch (e: Exception) {
                    false
                }
            } ?: run {
                promise.reject("tiktok_not_installed", "TikTok is not installed")
                return
            }
            activity.grantUriPermission(target, uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
            val intent = Intent(Intent.ACTION_SEND).apply {
                setPackage(target)
                type = "image/png"
                putExtra(Intent.EXTRA_STREAM, uri)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            activity.startActivity(intent)
            promise.resolve(null)
        } catch (e: Exception) {
            promise.reject("share_failed", e.message ?: "Unknown error", e)
        }
    }
}
