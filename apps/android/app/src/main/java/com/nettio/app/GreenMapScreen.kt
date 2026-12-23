package com.nettio.app

import android.annotation.SuppressLint
import android.graphics.Bitmap
import android.util.Base64
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.text.font.FontWeight
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

@Composable
fun GreenMapScreen(
    reports: List<NettioEnvironmentReport>,
    myReports: List<NettioEnvironmentReport>,
    loading: Boolean,
    error: String,
    city: String,
    signedIn: Boolean,
    onRefresh: () -> Unit,
    onReport: () -> Unit,
    onSignIn: () -> Unit
) {
    LazyColumn(
        modifier = Modifier.fillMaxSize().background(Color(0xFFF7F8F6)),
        contentPadding = PaddingValues(start = 18.dp, end = 18.dp, top = 22.dp, bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            Text("Green Map", color = Color(0xFF20312A), fontSize = 28.sp, fontWeight = FontWeight.ExtraBold)
            Spacer(Modifier.height(5.dp))
            Text("See environmental concerns shared by the community and report what needs attention.", color = Color(0xFF718078), fontSize = 13.sp, lineHeight = 19.sp)
        }
        item {
            Surface(color = Color(0xFFE6F3EE), shape = RoundedCornerShape(18.dp)) {
                Row(Modifier.fillMaxWidth().padding(14.dp), verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                    Text("🌱", fontSize = 25.sp)
                    Spacer(Modifier.width(11.dp))
                    Column(Modifier.weight(1f)) {
                        Text("A cleaner community starts with visibility.", color = Color(0xFF176C54), fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        Text("Nettio records reports and can refer them to relevant operators or authorities. Reporting does not guarantee immediate cleanup.", color = Color(0xFF577268), fontSize = 10.sp, lineHeight = 15.sp)
                    }
                }
            }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                StatTile("On the map", reports.size.toString(), Color(0xFFE9F0FA), Color(0xFF477FC2), Modifier.weight(1f))
                StatTile("Area", city, Color(0xFFFAF0E2), Color(0xFFBE843C), Modifier.weight(1f))
            }
        }
        item {
            Surface(color = Color.White, shape = RoundedCornerShape(22.dp), shadowElevation = 1.dp) {
                Column(Modifier.padding(8.dp)) {
                    GreenMapWebView(reports = reports, city = city, modifier = Modifier.fillMaxWidth().height(300.dp))
                    Text("Map pins show approximate locations of reports reviewed for community visibility.", Modifier.padding(horizontal = 9.dp, vertical = 8.dp), color = Color(0xFF718078), fontSize = 10.sp, lineHeight = 14.sp)
                }
            }
        }
        item {
            Button(
                onClick = if (signedIn) onReport else onSignIn,
                modifier = Modifier.fillMaxWidth().height(52.dp),
                shape = RoundedCornerShape(16.dp),
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF176C54))
            ) {
                Text("＋  Report an environmental issue", fontSize = 13.sp, fontWeight = FontWeight.Bold)
            }
        }
        if (signedIn) {
            item {
                Text("Your submissions", color = Color(0xFF20312A), fontSize = 17.sp, fontWeight = FontWeight.Bold)
            }
            if (myReports.isEmpty()) {
                item {
                    Text("Your reports will appear here with their review status.", color = Color(0xFF718078), fontSize = 11.sp)
                }
            }
            items(myReports.take(30), key = { "mine-${it.id}" }) { report ->
                Surface(color = Color.White, shape = RoundedCornerShape(16.dp), shadowElevation = 1.dp) {
                    Column(Modifier.fillMaxWidth().padding(14.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                        Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                            Text(report.title, Modifier.weight(1f), color = Color(0xFF20312A), fontSize = 12.sp, fontWeight = FontWeight.Bold)
                            StatusPill(report.status)
                        }
                        Text(reportTypeLabel(report.reportType), color = Color(0xFF718078), fontSize = 10.sp)
                        if (report.address.isNotBlank()) Text("📍 ${report.address}", color = Color(0xFF718078), fontSize = 10.sp)
                    }
                }
            }
        }
        item {
            Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                Text("Community reports", Modifier.weight(1f), color = Color(0xFF20312A), fontSize = 17.sp, fontWeight = FontWeight.Bold)
                TextButton(onClick = onRefresh) { Text("Refresh", color = Color(0xFF25856B)) }
            }
        }
        if (loading) item { LinearProgressIndicator(Modifier.fillMaxWidth(), color = Color(0xFF25856B)) }
        if (error.isNotBlank()) {
            item {
                Surface(color = Color(0xFFFFF0EF), shape = RoundedCornerShape(14.dp)) {
                    Text(error, Modifier.padding(14.dp), color = Color(0xFF9D4741), fontSize = 12.sp)
                }
            }
        }
        if (!loading && reports.isEmpty()) {
            item {
                Surface(color = Color.White, shape = RoundedCornerShape(18.dp)) {
                    Column(Modifier.fillMaxWidth().padding(20.dp)) {
                        Text("No public reports yet", color = Color(0xFF20312A), fontSize = 14.sp, fontWeight = FontWeight.Bold)
                        Spacer(Modifier.height(5.dp))
                        Text("Reviewed community reports will appear here as they become available.", color = Color(0xFF718078), fontSize = 11.sp, lineHeight = 16.sp)
                    }
                }
            }
        }
        items(reports.take(40), key = { it.id }) { report ->
            Surface(color = Color.White, shape = RoundedCornerShape(17.dp), shadowElevation = 1.dp) {
                Column(Modifier.fillMaxWidth().padding(15.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                        Text(reportTypeLabel(report.reportType), Modifier.weight(1f), color = Color(0xFF20312A), fontWeight = FontWeight.Bold, fontSize = 12.sp)
                        StatusPill(report.status)
                    }
                    Text(report.title, color = Color(0xFF33443C), fontSize = 12.sp)
                    val location = listOf(report.neighborhood, report.city, report.address).filter { it.isNotBlank() }.joinToString(", ")
                    if (location.isNotBlank()) Text("📍 $location", color = Color(0xFF718078), fontSize = 10.sp)
                    if (report.description.isNotBlank()) Text(report.description, color = Color(0xFF718078), fontSize = 11.sp, lineHeight = 16.sp)
                }
            }
        }
    }
}

@Composable
private fun StatTile(label: String, value: String, background: Color, accent: Color, modifier: Modifier = Modifier) {
    Surface(modifier, color = background, shape = RoundedCornerShape(15.dp)) {
        Column(Modifier.padding(horizontal = 14.dp, vertical = 12.dp)) {
            Text(label, color = accent, fontSize = 10.sp, fontWeight = FontWeight.SemiBold)
            Spacer(Modifier.height(4.dp))
            Text(value, color = Color(0xFF24352E), fontSize = 15.sp, fontWeight = FontWeight.Bold, maxLines = 1)
        }
    }
}

@Composable
private fun StatusPill(status: String) {
    val (label, color, bg) = when (status) {
        "submitted" -> Triple("Submitted", Color(0xFF6D7580), Color(0xFFF0F2F4))
        "under_review" -> Triple("Under review", Color(0xFF6D7580), Color(0xFFF0F2F4))
        "resolved" -> Triple("Resolved", Color(0xFF1F785C), Color(0xFFE6F3EE))
        "referred" -> Triple("Referred", Color(0xFF477FC2), Color(0xFFE9F0FA))
        "campaign" -> Triple("Campaign", Color(0xFF9A6D2C), Color(0xFFFAF0E2))
        "closed" -> Triple("Closed", Color(0xFF59636E), Color(0xFFEFF1F3))
        "rejected" -> Triple("Not accepted", Color(0xFF9D4741), Color(0xFFFFF0EF))
        else -> Triple("Under review", Color(0xFF6D7580), Color(0xFFF0F2F4))
    }
    Surface(color = bg, shape = RoundedCornerShape(30.dp)) {
        Text(label, Modifier.padding(horizontal = 8.dp, vertical = 5.dp), color = color, fontSize = 9.sp, fontWeight = FontWeight.SemiBold)
    }
}

private fun reportTypeLabel(type: String): String = when (type) {
    "illegal_dumping" -> "Illegal dumping"
    "overflowing_bin" -> "Overflowing bin"
    "blocked_drain" -> "Blocked drain"
    "litter" -> "Litter"
    "burning_waste" -> "Burning waste"
    else -> "Community report"
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun GreenMapWebView(
    reports: List<NettioEnvironmentReport>,
    city: String,
    modifier: Modifier = Modifier
) {
    val mapJson = remember(reports) {
        JSONArray().apply {
            reports.forEach { item ->
                if (item.latitude != null && item.longitude != null) {
                    put(JSONObject()
                        .put("lat", item.latitude)
                        .put("lng", item.longitude)
                        .put("title", item.title)
                        .put("type", reportTypeLabel(item.reportType))
                        .put("status", item.status)
                        .put("address", item.address.ifBlank { listOf(item.neighborhood, item.city).filter(String::isNotBlank).joinToString(", ") }))
                }
            }
        }.toString()
    }
    val encoded = remember(mapJson) { Base64.encodeToString(mapJson.toByteArray(Charsets.UTF_8), Base64.NO_WRAP) }
    val cityCenter = when (city.lowercase()) {
        "yaoundé", "yaounde" -> "3.8667,11.5167"
        "bafoussam" -> "5.4781,10.4175"
        "bamenda" -> "5.9597,10.1453"
        "limbe" -> "4.0236,9.2067"
        "kribi" -> "2.9400,9.9100"
        "garoua" -> "9.3014,13.3977"
        "bertoua" -> "4.5773,13.6846"
        else -> "4.0511,9.7679"
    }
    val html = remember(encoded, cityCenter) {
        """
        <!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
        <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
        <style>html,body,#map{height:100%;width:100%;margin:0;background:#eaf0ed;font-family:Arial,sans-serif}.leaflet-popup-content-wrapper{border-radius:12px}.leaflet-popup-content{font-size:12px;line-height:1.4}</style>
        </head><body><div id="map"></div>
        <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
        <script>
        const center=[$cityCenter];
        const map=L.map('map',{zoomControl:true}).setView(center,12);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(map);
        const reports=JSON.parse(decodeURIComponent(escape(atob('$encoded'))));
        const bounds=[];
        const escapeHtml=(value)=>String(value||'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
        reports.forEach(r=>{
          const marker=L.circleMarker([r.lat,r.lng],{radius:8,color:'#ffffff',weight:2,fillColor:r.status==='resolved'?'#278568':'#d18b3d',fillOpacity:0.95}).addTo(map);
          marker.bindPopup('<b>'+escapeHtml(r.title||'Community report')+'</b><br>'+escapeHtml(r.type||'')+'<br>'+escapeHtml(r.address||''));
          bounds.push([r.lat,r.lng]);
        });
        if(bounds.length>1)map.fitBounds(bounds,{padding:[24,24],maxZoom:14});
        </script></body></html>
        """.trimIndent()
    }
    AndroidView(
        modifier = modifier,
        factory = { context ->
            WebView(context).apply {
                settings.javaScriptEnabled = true
                settings.domStorageEnabled = true
                settings.allowFileAccess = false
                settings.allowContentAccess = false
                settings.mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW
                webViewClient = object : WebViewClient() {
                    override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) { super.onPageStarted(view, url, favicon) }
                }
                loadDataWithBaseURL("https://nettio.local/", html, "text/html", "UTF-8", null)
            }
        },
        update = { view -> view.loadDataWithBaseURL("https://nettio.local/", html, "text/html", "UTF-8", null) }
    )
}

@Composable
fun EnvironmentReportDialog(
    city: String,
    busy: Boolean,
    error: String,
    onDismiss: () -> Unit,
    onSubmit: (String, String, String, String, Double?, Double?) -> Unit
) {
    var type by remember { mutableStateOf("illegal_dumping") }
    var title by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }
    var address by remember(city) { mutableStateOf(city) }
    var latitude by remember { mutableStateOf<Double?>(null) }
    var longitude by remember { mutableStateOf<Double?>(null) }
    val types = listOf(
        "illegal_dumping" to "Illegal dumping",
        "overflowing_bin" to "Overflowing bin",
        "blocked_drain" to "Blocked drain",
        "litter" to "Litter",
        "burning_waste" to "Burning waste",
        "other" to "Other"
    )
    AlertDialog(
        onDismissRequest = { if (!busy) onDismiss() },
        title = { Text("Report an environmental issue", fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(9.dp)) {
                Text("Choose the issue and describe where it is. Reports are reviewed before appearing on the public map.", color = Color(0xFF718078), fontSize = 11.sp, lineHeight = 16.sp)
                types.chunked(2).forEach { row ->
                    Row(horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                        row.forEach { (key, label) ->
                            val active = type == key
                            Surface(
                                modifier = Modifier.weight(1f),
                                onClick = { type = key },
                                shape = RoundedCornerShape(12.dp),
                                color = if (active) Color(0xFFE6F3EE) else Color(0xFFF5F6F5),
                                border = androidx.compose.foundation.BorderStroke(1.dp, if (active) Color(0xFF25856B) else Color.Transparent)
                            ) {
                                Text(label, Modifier.padding(9.dp), color = if (active) Color(0xFF176C54) else Color(0xFF53645B), fontSize = 10.sp, fontWeight = FontWeight.SemiBold)
                            }
                        }
                    }
                }
                OutlinedTextField(title, { title = it.take(160) }, modifier = Modifier.fillMaxWidth(), label = { Text("Short title") }, singleLine = true)
                OutlinedTextField(description, { description = it.take(3000) }, modifier = Modifier.fillMaxWidth(), label = { Text("What happened? (optional)") }, minLines = 2)
                OutlinedTextField(address, { address = it.take(500) }, modifier = Modifier.fillMaxWidth(), label = { Text("City, neighbourhood and address") }, minLines = 2)
                Text("Tap the map to place an approximate pin for the report.", color = Color(0xFF718078), fontSize = 10.sp)
                GreenMapLocationPicker(
                    city = city,
                    latitude = latitude,
                    longitude = longitude,
                    onLocationSelected = { lat, lng -> latitude = lat; longitude = lng }
                )
                if (latitude != null && longitude != null) {
                    Text("Pinned: %.5f, %.5f".format(latitude, longitude), color = Color(0xFF25856B), fontSize = 10.sp)
                }
                if (error.isNotBlank()) Text(error, color = MaterialTheme.colorScheme.error, fontSize = 11.sp)
            }
        },
        confirmButton = {
            Button(
                onClick = { onSubmit(type, title.trim(), description.trim(), address.trim(), latitude, longitude) },
                enabled = !busy && title.trim().length >= 4 && address.trim().isNotBlank(),
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF176C54))
            ) {
                if (busy) CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp)
                else Text("Submit report")
            }
        },
        dismissButton = { TextButton(onClick = onDismiss, enabled = !busy) { Text("Cancel") } },
        shape = RoundedCornerShape(22.dp)
    )
}


@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun GreenMapLocationPicker(
    city: String,
    latitude: Double?,
    longitude: Double?,
    onLocationSelected: (Double, Double) -> Unit
) {
    val callback = rememberUpdatedState(onLocationSelected)
    val center = when (city.lowercase()) {
        "yaoundé", "yaounde" -> "3.8667,11.5167"
        "bafoussam" -> "5.4781,10.4175"
        "bamenda" -> "5.9597,10.1453"
        "limbe" -> "4.0236,9.2067"
        "kribi" -> "2.9400,9.9100"
        "garoua" -> "9.3014,13.3977"
        "bertoua" -> "4.5773,13.6846"
        else -> "4.0511,9.7679"
    }
    val html = remember(center) {
        """
        <!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
        <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
        <style>html,body,#map{height:100%;width:100%;margin:0;background:#eaf0ed}</style>
        </head><body><div id="map"></div>
        <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
        <script>
          const map=L.map('map',{zoomControl:false}).setView([$center],13);
          L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(map);
          let pin=null;
          map.on('click',e=>{
            if(pin)map.removeLayer(pin);
            pin=L.marker(e.latlng).addTo(map).bindPopup('Report location').openPopup();
            if(window.AndroidBridge)window.AndroidBridge.onPicked(e.latlng.lat,e.latlng.lng);
          });
        </script></body></html>
        """.trimIndent()
    }
    AndroidView(
        modifier = Modifier.fillMaxWidth().height(185.dp),
        factory = { context ->
            WebView(context).apply {
                settings.javaScriptEnabled = true
                settings.domStorageEnabled = true
                settings.allowFileAccess = false
                settings.allowContentAccess = false
                settings.mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW
                addJavascriptInterface(object {
                    @android.webkit.JavascriptInterface
                    fun onPicked(lat: Double, lng: Double) {
                        android.os.Handler(android.os.Looper.getMainLooper()).post {
                            callback.value(lat, lng)
                        }
                    }
                }, "AndroidBridge")
                webViewClient = WebViewClient()
                loadDataWithBaseURL("https://nettio.local/", html, "text/html", "UTF-8", null)
            }
        },
        update = { /* The map is interactive; do not reload while a user is choosing a pin. */ }
    )
}
