package com.fitcore.coach;

import android.Manifest;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.sun.jna.Function;
import java.io.IOException;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.vosk.Model;
import org.vosk.Recognizer;
import org.vosk.android.RecognitionListener;
import org.vosk.android.SpeechService;
import org.vosk.android.StorageService;

/**
 * Control por voz con Vosk: el reconocimiento corre en el teléfono y escucha sin cortes (sin los pitidos del
 * reconocimiento de Google, que se apaga y se vuelve a encender), limitado a las frases que entrega la app.
 * Cada frase reconocida llega a la app con el evento {@code result}.
 */
@CapacitorPlugin(name = "VoiceCommands", permissions = @Permission(alias = VoiceCommandsPlugin.MICROPHONE, strings = { Manifest.permission.RECORD_AUDIO }))
public class VoiceCommandsPlugin extends Plugin implements RecognitionListener {

    static final String MICROPHONE = "microphone";
    /** Carpeta del modelo en los assets (la arma la tarea {@code voskModel} de Gradle). */
    private static final String MODEL_ASSET = "model-es";
    private static final float SAMPLE_RATE = 16000f;

    private Model model;
    private SpeechService speechService;

    @PluginMethod
    public void start(PluginCall call) {
        if (getPermissionState(MICROPHONE) != PermissionState.GRANTED) {
            requestPermissionForAlias(MICROPHONE, call, "microphoneResult");
            return;
        }
        withModel(call, () -> listen(call));
    }

    @PermissionCallback
    private void microphoneResult(PluginCall call) {
        if (getPermissionState(MICROPHONE) == PermissionState.GRANTED) withModel(call, () -> listen(call));
        else call.reject("microphone-denied");
    }

    @PluginMethod
    public void stop(PluginCall call) {
        stopListening();
        call.resolve();
    }

    /**
     * Si el modelo conoce la palabra: solo así se puede usar como nombre del coach. La API de Java de Vosk no trae esta
     * función, así que se llama directo a la librería nativa ({@code vosk_model_find_word}, -1 si no está).
     */
    @PluginMethod
    public void knowsWord(PluginCall call) {
        String word = call.getString("word");
        if (word == null || word.isEmpty()) {
            call.reject("Falta la palabra.");
            return;
        }
        withModel(call, () -> {
            int id = Function.getFunction("vosk", "vosk_model_find_word").invokeInt(new Object[] { model.getPointer(), word });
            JSObject result = new JSObject();
            result.put("known", id >= 0);
            call.resolve(result);
        });
    }

    /** Mientras el coach habla no se escucha, para que no se oiga a sí mismo. */
    @PluginMethod
    public void setPaused(PluginCall call) {
        if (speechService != null) speechService.setPause(Boolean.TRUE.equals(call.getBoolean("paused", false)));
        call.resolve();
    }

    /** El modelo se descomprime de los assets la primera vez (unos segundos) y luego queda cargado. */
    private void withModel(PluginCall call, Runnable then) {
        if (model != null) {
            then.run();
            return;
        }
        StorageService.unpack(
            getContext(),
            MODEL_ASSET,
            "model",
            (loaded) -> {
                model = loaded;
                then.run();
            },
            (error) -> call.reject("model-error", error)
        );
    }

    private void listen(PluginCall call) {
        JSArray phrases = call.getArray("phrases");
        if (phrases == null || phrases.length() == 0) {
            call.reject("Faltan las frases que se deben reconocer.");
            return;
        }
        stopListening();
        try {
            // Lo que no sea una de las frases se reconoce como «[unk]» y se descarta.
            phrases.put("[unk]");
            Recognizer recognizer = new Recognizer(model, SAMPLE_RATE, phrases.toString());
            // Con la confianza de cada palabra la app distingue un nombre dicho de verdad de uno forzado por la gramática.
            recognizer.setWords(true);
            speechService = new SpeechService(recognizer, SAMPLE_RATE);
            speechService.startListening(this);
            call.resolve();
        } catch (IOException error) {
            call.reject("microphone-error", error);
        }
    }

    private void stopListening() {
        if (speechService == null) return;
        speechService.stop();
        speechService.shutdown();
        speechService = null;
    }

    /**
     * Al salir de la app se suelta el micrófono aunque la app web no alcance a apagar la escucha. Es al dejar de verse
     * (no al pausarse), para no cortarla con el diálogo que pide el permiso del micrófono.
     */
    @Override
    protected void handleOnStop() {
        stopListening();
    }

    @Override
    protected void handleOnDestroy() {
        stopListening();
        if (model != null) {
            model.close();
            model = null;
        }
    }

    @Override
    public void onResult(String hypothesis) {
        try {
            JSONObject parsed = new JSONObject(hypothesis);
            String text = parsed.optString("text", "");
            if (text.isEmpty() || text.equals("[unk]")) return;
            JSObject result = new JSObject();
            result.put("text", text);
            // Confianza (0 a 1) de la primera palabra, la que debería ser el nombre del coach.
            JSONArray words = parsed.optJSONArray("result");
            JSONObject first = words == null ? null : words.optJSONObject(0);
            result.put("firstConfidence", first == null ? 0 : first.optDouble("conf", 0));
            notifyListeners("result", result);
        } catch (JSONException ignored) {
            // Vosk siempre entrega JSON; un resultado ilegible no es una frase.
        }
    }

    @Override
    public void onPartialResult(String hypothesis) {}

    @Override
    public void onFinalResult(String hypothesis) {
        onResult(hypothesis);
    }

    @Override
    public void onError(Exception error) {
        stopListening();
        JSObject event = new JSObject();
        event.put("message", error.getMessage());
        notifyListeners("error", event);
    }

    @Override
    public void onTimeout() {}
}
