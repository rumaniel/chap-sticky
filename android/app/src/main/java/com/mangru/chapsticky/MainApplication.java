package com.mangru.chapsticky;

import android.app.Application;

import com.google.android.gms.games.PlayGamesSdk;

/**
 * Play 게임즈 SDK 는 Application.onCreate 에서 초기화해야 한다 (공식 문서).
 * 게임 ID 가 비어 있으면 초기화하지 않는다 — 그 빌드는 Play 게임즈와 통신하지 않는다.
 */
public class MainApplication extends Application {
    @Override
    public void onCreate() {
        super.onCreate();
        if (PlayGamesPlugin.enabled(this)) PlayGamesSdk.initialize(this);
    }
}
