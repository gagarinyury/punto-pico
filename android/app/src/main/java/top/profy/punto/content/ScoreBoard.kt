package top.profy.punto.content

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pico.spatial.ui.design.Text

/** The game's numbers (js/src/host/score.ts): set from the frame loop, drawn by Compose. */
object ScoreState {
    val values = mutableStateOf<List<Pair<String, String>>>(emptyList())
}

/** Punto's score board: up to four numbers with their labels, dark rounded plate. */
@Composable
fun ScoreBoard() {
    val values = ScoreState.values.value
    if (values.isEmpty()) return
    Row(
        modifier = Modifier
            .background(Color(0xEB16181E), RoundedCornerShape(36.dp))
            .padding(horizontal = 28.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        values.forEach { (label, value) ->
            Column(modifier = Modifier.padding(horizontal = 18.dp).widthIn(min = 80.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(label.uppercase(), color = Color(0xFF9AA0AD), fontSize = 22.sp, fontWeight = FontWeight.SemiBold)
                Text(value, color = Color.White, fontSize = 56.sp, fontWeight = FontWeight.Bold)
            }
        }
    }
}
