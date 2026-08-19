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

    // The app's only share primitive: hand one file to whatever the user picks. Intent.createChooser
    // is served by the system chooser, which is exempt from package-visibility filtering, so this needs
    // no <queries> entries and names no third-party app.
    override fun shareFile(path: String, fileName: String, mimeType: String, title: String, promise: Promise) {
        try {
            val activity = currentActivity ?: run {
                promise.reject("no_activity", "No current activity")
                return
            }
            // Nothing ever reads these back, and an export is a full copy of the storage document, so
            // clear the previous one rather than accumulating them in cache forever.
            File(reactApplicationContext.cacheDir, "shareimages").listFiles()?.forEach { it.delete() }
            val uri = copyToShareCache(path, fileName) ?: run {
                promise.reject("invalid_file", "Failed to read $fileName")
                return
            }
            val intent = Intent(Intent.ACTION_SEND).apply {
                type = mimeType
                putExtra(Intent.EXTRA_STREAM, uri)
                putExtra(Intent.EXTRA_SUBJECT, title)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            val chooser = Intent.createChooser(intent, title).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            activity.startActivity(chooser)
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

}
