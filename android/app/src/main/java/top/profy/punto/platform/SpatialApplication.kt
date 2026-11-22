package top.profy.punto.platform

import android.app.Application
import com.pico.spatial.ui.foundation.dsl.launch
import top.profy.punto.mainApp

class SpatialApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        launch(::mainApp)
    }
}
