package com.liftosaur.www.twa.eventreporter

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.liftosaur.www.twa.BuildConfig
import com.liftosaur.www.twa.specs.NativeLiftosaurEventReporterSpec

// The module is kept registered and the spec kept intact on purpose: the JS side resolves it with
// TurboModuleRegistry.getEnforcing at module import, so removing it would crash at boot rather than
// at first use. getAppVersion is a real, non-telemetry caller. Everything else is inert.
class LiftosaurEventReporterModule(reactContext: ReactApplicationContext) :
    NativeLiftosaurEventReporterSpec(reactContext) {

    override fun getLastTerminationInfo(promise: Promise) {
        promise.resolve(null)
    }

    override fun flushPendingTelemetry(promise: Promise) {
        promise.resolve(null)
    }

    override fun getAppVersion(): String {
        return BuildConfig.VERSION_CODE.toString()
    }

    override fun getDeviceModel(): String {
        return ""
    }
}
