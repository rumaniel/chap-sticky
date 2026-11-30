package com.mangru.chapsticky;

import android.content.Context;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.games.AuthenticationResult;
import com.google.android.gms.games.PlayGames;
import com.google.android.gms.tasks.Task;

/**
 * Play 게임즈 서비스 v2 의 얇은 래퍼. game/js/gamesvc.js 가 부른다.
 *
 * 게임 ID(app/build.gradle 의 playGamesProjectId)가 비어 있으면 꺼진 상태다:
 * MainApplication 이 SDK 를 초기화하지 않고, 매니페스트가 라이브러리의 자동 초기화 프로바이더를 끄고, 여기의 모든 메서드는 Play 게임즈를
 * 건드리지 않은 채 available:false 로 끝난다. 콘솔에서 ID 를 받기 전의 빌드가
 * 지금까지의 앱과 똑같이 동작하게 하는 장치다.
 *
 * 업적·기록의 진실의 원천은 웹 쪽 로컬 세이브다. 여기서는 받은 값을 보내기만 한다.
 */
@CapacitorPlugin(name = "PlayGames")
public class PlayGamesPlugin extends Plugin {

    /** 게임 ID 가 들어 있는가. MainApplication 도 같은 판단으로 SDK 를 켠다. */
    static boolean enabled(Context context) {
        return !context.getString(R.string.game_services_project_id).trim().isEmpty();
    }

    /** 꺼져 있으면 available:false 로 응답하고 true 를 돌려준다. */
    private boolean off(PluginCall call) {
        if (enabled(getContext())) return false;
        JSObject r = new JSObject();
        r.put("available", false);
        r.put("signedIn", false);
        call.resolve(r);
        return true;
    }

    private void auth(PluginCall call, Task<AuthenticationResult> task) {
        JSObject r = new JSObject();
        r.put("available", true);
        r.put("signedIn", task.isSuccessful() && task.getResult().isAuthenticated());
        call.resolve(r);
    }

    /** SDK 가 앱 시작 때 스스로 시도한 로그인의 결과. */
    @PluginMethod
    public void status(PluginCall call) {
        if (off(call)) return;
        PlayGames.getGamesSignInClient(getActivity()).isAuthenticated()
            .addOnCompleteListener(task -> auth(call, task));
    }

    /** 사용자가 버튼을 눌렀을 때의 수동 로그인. */
    @PluginMethod
    public void signIn(PluginCall call) {
        if (off(call)) return;
        PlayGames.getGamesSignInClient(getActivity()).signIn()
            .addOnCompleteListener(task -> auth(call, task));
    }

    @PluginMethod
    public void unlock(PluginCall call) {
        if (off(call)) return;
        String id = call.getString("id");
        if (id == null || id.isEmpty()) { call.reject("id required"); return; }
        PlayGames.getAchievementsClient(getActivity()).unlock(id);
        call.resolve();
    }

    /** 증분형 업적의 진행도를 절대값으로 맞춘다 (이미 더 높으면 Play 게임즈가 무시한다). */
    @PluginMethod
    public void setSteps(PluginCall call) {
        if (off(call)) return;
        String id = call.getString("id");
        Integer steps = call.getInt("steps");
        if (id == null || id.isEmpty() || steps == null || steps < 1) { call.reject("id and steps required"); return; }
        PlayGames.getAchievementsClient(getActivity()).setSteps(id, steps);
        call.resolve();
    }

    @PluginMethod
    public void submitScore(PluginCall call) {
        if (off(call)) return;
        String id = call.getString("id");
        Double score = call.getDouble("score");
        if (id == null || id.isEmpty() || score == null) { call.reject("id and score required"); return; }
        PlayGames.getLeaderboardsClient(getActivity()).submitScore(id, Math.round(score));
        call.resolve();
    }

    @PluginMethod
    public void showAchievements(PluginCall call) {
        if (off(call)) return;
        PlayGames.getAchievementsClient(getActivity()).getAchievementsIntent()
            .addOnSuccessListener(intent -> startActivityForResult(call, intent, "uiClosed"))
            .addOnFailureListener(e -> call.reject(e.getMessage()));
    }

    /** id 가 있으면 그 순위표, 없으면 순위표 목록. */
    @PluginMethod
    public void showLeaderboard(PluginCall call) {
        if (off(call)) return;
        String id = call.getString("id");
        Task<android.content.Intent> intent = (id == null || id.isEmpty())
            ? PlayGames.getLeaderboardsClient(getActivity()).getAllLeaderboardsIntent()
            : PlayGames.getLeaderboardsClient(getActivity()).getLeaderboardIntent(id);
        intent
            .addOnSuccessListener(i -> startActivityForResult(call, i, "uiClosed"))
            .addOnFailureListener(e -> call.reject(e.getMessage()));
    }

    @ActivityCallback
    private void uiClosed(PluginCall call, ActivityResult result) {
        if (call != null) call.resolve();
    }
}
