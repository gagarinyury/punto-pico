package top.profy.punto.content

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pico.spatial.ui.design.Button
import com.pico.spatial.ui.design.PicoTheme
import com.pico.spatial.ui.design.Text
import com.pico.spatial.ui.design.TextField
import top.profy.punto.engine.CoderClient

/** What the chat shows; set from the network threads and the frame loop. */
object ChatState {
    /** the game running now (for "change it") */
    val current = mutableStateOf<String?>(null)
    val status = mutableStateOf("Скажи, что сделать — Пунто напишет код.")
    val busy = mutableStateOf(false)
    val history = mutableStateOf(listOf<String>())
}

/** A phrase from the computer (the remote page, DevDrop.pollAsk) goes the same way as a typed one;
 *  "!change …" changes the running game. */
fun askFromDev(coder: CoderClient, line: String) {
    if (ChatState.busy.value) return
    val change = line.startsWith("!change ")
    val phrase = line.removePrefix("!change ").trim()
    val current = ChatState.current.value
    ChatState.busy.value = true
    ChatState.history.value = (ChatState.history.value + "› $phrase").takeLast(5)
    ChatState.status.value = if (change && current != null) "Пунто меняет…" else "Пунто кодит…"
    val done: (String?) -> Unit = { error ->
        ChatState.busy.value = false
        ChatState.status.value = error?.let { "Не вышло: ${it.take(160)}" } ?: "Готово ✓"
    }
    if (change && current != null) coder.change(current, phrase, done) else coder.make(phrase, done)
}

/** A typed chat with Punto's coder (voice comes later): a phrase → a new game, or a change of the running one. */
@Composable
fun ChatPanel(coder: CoderClient) {
    var text by remember { mutableStateOf("") }
    val busy = ChatState.busy.value
    fun send(change: Boolean) {
        val phrase = text.trim()
        if (phrase.isEmpty() || busy) return
        val current = ChatState.current.value
        ChatState.busy.value = true
        ChatState.history.value = (ChatState.history.value + "› $phrase").takeLast(5)
        ChatState.status.value = if (change && current != null) "Пунто меняет…" else "Пунто кодит…"
        text = ""
        val done: (String?) -> Unit = { error ->
            ChatState.busy.value = false
            ChatState.status.value = error?.let { "Не вышло: ${it.take(160)}" } ?: "Готово ✓"
        }
        if (change && current != null) coder.change(current, phrase, done) else coder.make(phrase, done)
    }
    PicoTheme { Column(
        modifier = Modifier.width(560.dp).background(Color(0xE61A1C22), RoundedCornerShape(28.dp)).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Text("Punto", color = Color.White, fontSize = 26.sp)
        ChatState.history.value.forEach { Text(it, color = Color(0xFFB8BECC), fontSize = 18.sp) }
        TextField(
            value = text,
            onValueChange = { text = it },
            placeholder = { Text("Например: аквариум с рыбками вокруг меня") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Button(onClick = { send(change = false) }, enabled = !busy) { Text("Сделать") }
            Button(onClick = { send(change = true) }, enabled = !busy && ChatState.current.value != null) { Text("Изменить") }
        }
        Text(ChatState.status.value, color = Color(0xFF9AA0AD), fontSize = 18.sp)
        Text("Печатать: http://localhost:8797 на Маке", color = Color(0xFF6E7480), fontSize = 14.sp)
    } }
}
