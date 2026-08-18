package com.liftosaur.www.twa

import android.app.Application
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost
import com.liftosaur.www.twa.eventreporter.LiftosaurEventReporterPackage
import com.liftosaur.www.twa.fasttext.FastTextPackage
import com.liftosaur.www.twa.liftoeditor.LiftoEditorPackage
import com.liftosaur.www.twa.imageresizer.LiftosaurImageResizerPackage
import com.liftosaur.www.twa.lftupdater.LftUpdaterPackage
import com.liftosaur.www.twa.liveactivity.LiftosaurLiveActivityPackage
import com.liftosaur.www.twa.share.LiftosaurSharePackage
import com.liftosaur.www.twa.timer.LiftosaurTimerPackage

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          add(LiftosaurSharePackage())
          add(LiftosaurTimerPackage())
          add(LiftosaurLiveActivityPackage())
          add(LiftosaurEventReporterPackage())
          add(LftUpdaterPackage())
          add(FastTextPackage())
          add(LiftoEditorPackage())
          add(LiftosaurImageResizerPackage())
        },
      jsMainModulePath = "index",
      // OTA is disabled at build time, so the bundle always comes from assets.
      jsBundleFilePath = null,
    )
  }

  override fun onCreate() {
    super.onCreate()
    loadReactNative(this)
  }
}
