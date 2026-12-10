package app.photoflow.crash

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CrashReportScrubberTest {
    private fun scrub(text: String) = CrashReportScrubber.scrub(text)

    @Test
    fun replacesUrlsWithoutKeepingCredentials() {
        val out = scrub("PUT https://anna:secret@cloud.example.com:8443/remote.php/dav/files/anna/x?y=1 failed")
        assertEquals("PUT https://[server]/[path] failed", out)
    }

    @Test
    fun replacesOkHttpConnectHostAndIp() {
        assertEquals(
            "Failed to connect to [server]/[ip]:443",
            scrub("Failed to connect to cloud.example.com/192.168.1.5:443"),
        )
        assertEquals(
            "Unable to resolve host \"[server]\": No address associated with hostname",
            scrub("Unable to resolve host \"nextcloud.home.lan\": No address associated with hostname"),
        )
    }

    @Test
    fun replacesIpv6Addresses() {
        assertEquals("connect to [ip] port 443", scrub("connect to fe80::1c2:3ff:fe4a:1 port 443"))
        assertEquals("at 10:30:00", scrub("at 10:30:00"))
    }

    @Test
    fun replacesContentAndFileUrisAndStoragePaths() {
        assertEquals("open content://[uri] failed", scrub("open content://media/external/images/media/42 failed"))
        assertEquals("file://[path]", scrub("file:///storage/emulated/0/DCIM/a.jpg"))
        assertEquals("[path]: open failed", scrub("/storage/emulated/0/DCIM/Camera: open failed"))
        assertEquals("cannot write [path]", scrub("cannot write /data/user/0/app.photoflow/cache/x"))
    }

    @Test
    fun replacesMediaFileNamesButKeepsTheExtension() {
        assertEquals("[file].jpg not found", scrub("IMG_20261210_101500.jpg not found"))
        assertEquals("[file].MP4", scrub("Holiday clip.MP4").substringAfter(' '))
        assertEquals("[file].heic", scrub("photo.heic"))
    }

    @Test
    fun replacesEmailAddresses() {
        assertEquals("user [email] not allowed", scrub("user anna.b@example.org not allowed"))
    }

    @Test
    fun redactsSecrets() {
        assertEquals("Authorization: [redacted]", scrub("Authorization: Basic YW5uYTpzZWNyZXQ="))
        assertEquals("got Bearer [redacted] back", scrub("got Bearer abc.def.ghi back"))
        assertEquals("password=[redacted]&x", scrub("password=hunter2&x"))
        assertEquals("appPassword=[redacted]", scrub("appPassword=abcd-efgh"))
        assertEquals("token=[redacted]", scrub("token=xyz"))
    }

    @Test
    fun keepsCodeNames() {
        val message = "Attempt to invoke virtual method 'void android.view.View.setX(float)' on a null object reference"
        assertEquals(message, scrub(message))
        assertEquals(
            "com.example.Foo cannot be cast to java.lang.String",
            scrub("com.example.Foo cannot be cast to java.lang.String"),
        )
        assertEquals("app.photoflow.upload.UploadWorker.kt", scrub("app.photoflow.upload.UploadWorker.kt"))
        assertEquals("(UploadWorker.kt:88)", scrub("(UploadWorker.kt:88)"))
    }

    @Test
    fun scrubsOkHttpThreadNames() {
        val out = scrub("OkHttp https://cloud.example.com/remote.php/dav/files/anna/PhotoFlow/2026/March/a.jpg")
        assertEquals("OkHttp https://[server]/[path]", out)
        assertFalse(out.contains("anna"))
    }

    @Test
    fun handlesEmptyText() {
        assertEquals("", scrub(""))
        assertTrue(CrashReportScrubber.scrub(null).isEmpty())
    }
}
