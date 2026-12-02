import fs from 'node:fs';
import path from 'node:path';

const pkg = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8'));
const runNum = process.env.GITHUB_RUN_NUMBER;
const androidVersionName = runNum ? `${pkg.version}.${runNum}` : pkg.version;

const gradlePath = path.resolve('android/app/build.gradle');
if (fs.existsSync(gradlePath)) {
  let gradle = fs.readFileSync(gradlePath, 'utf8');
  if (!gradle.includes('ANDROID_VERSION_CODE')) {
    gradle = gradle.replace(
      /versionCode\s+\d+/,
      'versionCode System.getenv("ANDROID_VERSION_CODE") ? Integer.parseInt(System.getenv("ANDROID_VERSION_CODE")) : 100'
    );
  }
  gradle = gradle.replace(/versionName\s+"[^"]+"/, `versionName "${androidVersionName}"`);
  if (!gradle.includes('ciPersistent')) {
    gradle = gradle.replace(
      /buildTypes\s*\{/,
      `signingConfigs {
        ciPersistent {
            def ksPath = System.getenv("ANDROID_KEYSTORE_PATH")
            if (ksPath) {
                storeFile file(ksPath)
                storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias System.getenv("ANDROID_KEY_ALIAS")
                keyPassword System.getenv("ANDROID_KEY_PASSWORD")
            }
        }
    }
    buildTypes {
        debug {
            if (System.getenv("ANDROID_KEYSTORE_PATH")) {
                signingConfig signingConfigs.ciPersistent
            }
        }`
    );
    gradle = gradle.replace(
      /release\s*\{/,
      `release {
            if (System.getenv("ANDROID_KEYSTORE_PATH")) {
                signingConfig signingConfigs.ciPersistent
            }`
    );
  }
  fs.writeFileSync(gradlePath, gradle, 'utf8');
  console.log('Configured android/app/build.gradle for persistent signing & ANDROID_VERSION_CODE.');
}

const mainActivityPath = path.resolve('android/app/src/main/java/com/hexinfinity/colourcollector/MainActivity.java');
if (fs.existsSync(mainActivityPath)) {
  const mainActivity = `package com.hexinfinity.colourcollector;

import android.content.Intent;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginHandle;
import ee.forgr.capacitor.social.login.GoogleProvider;
import ee.forgr.capacitor.social.login.ModifiedMainActivityForSocialLoginPlugin;
import ee.forgr.capacitor.social.login.SocialLoginPlugin;

public class MainActivity extends BridgeActivity implements ModifiedMainActivityForSocialLoginPlugin {
    @Override
    public void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode >= GoogleProvider.REQUEST_AUTHORIZE_GOOGLE_MIN) {
            PluginHandle pluginHandle = getBridge().getPlugin("SocialLogin");
            if (pluginHandle != null) {
                Plugin plugin = pluginHandle.getInstance();
                if (plugin instanceof SocialLoginPlugin) {
                    ((SocialLoginPlugin) plugin).handleGoogleLoginIntent(requestCode, data);
                }
            }
        }
    }

    @Override
    public void IHaveModifiedTheMainActivityForTheUseWithSocialLoginPlugin() {}
}
`;
  fs.writeFileSync(mainActivityPath, mainActivity, 'utf8');
  console.log('Configured MainActivity.java for SocialLoginPlugin.');
}
