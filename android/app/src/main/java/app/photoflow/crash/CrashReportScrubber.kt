package app.photoflow.crash

/**
 * Removes user data from crash text before it can leave the phone: server addresses, IPs, content
 * URIs, storage paths, photo/video file names, e-mail addresses and secrets.
 *
 * Only messages and thread names go through here. Stack frames (`at app.photoflow.X.y(X.kt:12)`)
 * carry only code locations and are kept as they are.
 */
object CrashReportScrubber {
    private val SECRET_HEADER = Regex("""(?i)\b(authorization)\s*[:=]\s*(?:(?:basic|bearer)\s+)?[^\s,;]+""")
    private val BEARER = Regex("""(?i)\bbearer\s+[^\s,;]+""")
    private val SECRET_PARAM = Regex("""(?i)\b(app_?password|password|passwd|token|secret)\s*=\s*[^\s,;&]+""")
    private val HTTP_URL = Regex("""(?i)\b(https?)://[^\s"'<>()]+""")
    private val CONTENT_URI = Regex("""(?i)\bcontent://[^\s"'<>()]+""")
    private val FILE_URI = Regex("""(?i)\bfile://[^\s"'<>()]+""")
    private val STORAGE_PATH = Regex("""(?<![\w\]])/(?:storage|sdcard|data|mnt)(?:/[^\s"',:;()]*)?""")
    private val EMAIL = Regex("""[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}""")
    private val MEDIA_FILE = Regex(
        """(?i)[^\s/\\"'()\[\]]+\.(jpe?g|png|heic|heif|webp|gif|bmp|dng|raw|mp4|mov|3gp|mkv|webm|avi|m4v)\b""",
    )
    private val IPV4 = Regex("""\b(?:\d{1,3}\.){3}\d{1,3}\b""")
    private val IPV6 = Regex("""(?i)(?<![\w:.])(?:[0-9a-f]{0,4}:){2,7}[0-9a-f]{0,4}(?![\w:])""")
    // Lower-case dotted names only, and not followed by `.Name`, so class names such as
    // `com.example.Foo` or `UploadWorker.kt` are not mistaken for servers.
    private val HOST = Regex("""(?<![\w.\-\[])(?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,63}(?![\w\-]|\.\w)""")

    /** Dotted names that are code (packages, classes), not servers. */
    private val CODE_PREFIXES = listOf(
        "java.", "javax.", "android.", "androidx.", "kotlin.", "kotlinx.", "dalvik.", "libcore.",
        "okhttp3.", "okio.", "app.photoflow.", "com.getcapacitor.", "net.zetetic.", "org.json.", "sun.",
    )

    fun scrub(text: String?): String {
        if (text.isNullOrEmpty()) return text ?: ""
        var out: String = text
        out = SECRET_HEADER.replace(out) { "${it.groupValues[1]}: [redacted]" }
        out = BEARER.replace(out, "Bearer [redacted]")
        out = SECRET_PARAM.replace(out) { "${it.groupValues[1]}=[redacted]" }
        out = HTTP_URL.replace(out) { "${it.groupValues[1].lowercase()}://[server]/[path]" }
        out = CONTENT_URI.replace(out, "content://[uri]")
        out = FILE_URI.replace(out, "file://[path]")
        out = STORAGE_PATH.replace(out, "[path]")
        out = EMAIL.replace(out, "[email]")
        out = MEDIA_FILE.replace(out) { "[file].${it.groupValues[1]}" }
        out = IPV4.replace(out, "[ip]")
        out = IPV6.replace(out) { match ->
            val value = match.value
            val looksLikeIpv6 = value.contains("::") || value.any { it in 'a'..'f' || it in 'A'..'F' }
            if (looksLikeIpv6 && value.count { it == ':' } >= 2) "[ip]" else value
        }
        out = HOST.replace(out) { match ->
            if (CODE_PREFIXES.any { match.value.startsWith(it) }) match.value else "[server]"
        }
        return out
    }
}
