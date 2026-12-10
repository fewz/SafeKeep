package app.photoflow.crash

import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/** Facts about the app and phone that go at the top of a report. */
data class DeviceInfo(
    val versionName: String,
    val versionCode: Long,
    val debug: Boolean,
    val androidRelease: String,
    val sdkInt: Int,
    val manufacturer: String,
    val model: String,
)

/** Builds the plain-text crash report. Pure, so it is tested on the JVM. */
object CrashReport {
    const val MAX_LENGTH = 30_000
    const val MAX_FRAMES_PER_CAUSE = 40
    private const val MAX_CAUSES = 10
    const val SHORTENED = "[report shortened]"

    fun build(
        device: DeviceInfo,
        threadName: String,
        error: Throwable,
        crashCount: Int,
        time: Date = Date(),
        timeZone: TimeZone = TimeZone.getDefault(),
    ): String {
        val format = SimpleDateFormat("yyyy-MM-dd HH:mm '('XXX')'", Locale.US).apply { this.timeZone = timeZone }
        val text = StringBuilder()
        text.appendLine("Safekeep crash report")
        text.appendLine("App: ${device.versionName} (${device.versionCode})  ${if (device.debug) "debug" else "release"}")
        text.appendLine("Android: ${device.androidRelease} (API ${device.sdkInt})")
        text.appendLine("Device: ${deviceName(device)}")
        text.appendLine("Time: ${format.format(time)}")
        text.appendLine("Thread: ${CrashReportScrubber.scrub(threadName)}")
        text.appendLine("Crashes since last report: $crashCount")
        text.appendLine()
        appendTrace(text, error)
        return shorten(text.toString().trimEnd() + "\n")
    }

    private fun deviceName(device: DeviceInfo): String {
        val model = device.model.trim()
        val maker = device.manufacturer.trim()
        if (maker.isEmpty() || model.startsWith(maker, ignoreCase = true)) return model
        return "${maker.replaceFirstChar { it.uppercase() }} $model"
    }

    private fun appendTrace(text: StringBuilder, error: Throwable) {
        val seen = HashSet<Throwable>()
        var current: Throwable? = error
        var depth = 0
        while (current != null && depth < MAX_CAUSES && seen.add(current)) {
            val heading = heading(current)
            text.appendLine(if (depth == 0) heading else "Caused by: $heading")
            val frames = current.stackTrace
            frames.take(MAX_FRAMES_PER_CAUSE).forEach { text.appendLine("    at $it") }
            if (frames.size > MAX_FRAMES_PER_CAUSE) {
                text.appendLine("    ... ${frames.size - MAX_FRAMES_PER_CAUSE} more")
            }
            current = current.cause
            depth++
        }
    }

    private fun heading(error: Throwable): String {
        val message = error.message
        return if (message.isNullOrEmpty()) error.javaClass.name else "${error.javaClass.name}: ${CrashReportScrubber.scrub(message)}"
    }

    private fun shorten(report: String): String {
        if (report.length <= MAX_LENGTH) return report
        val cut = report.substring(0, MAX_LENGTH - SHORTENED.length - 1)
        return cut.substring(0, cut.lastIndexOf('\n') + 1) + SHORTENED + "\n"
    }
}
