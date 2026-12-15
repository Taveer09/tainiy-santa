"use client";

import { useEffect, useState } from "react";
import { useProductLocale } from "./locale";
import {
  activatePostalSound, DEFAULT_POSTAL_AUDIO, hasPostalAudio, isPostalCue, postalCue, POSTAL_AUDIO_KEY,
  readPostalAudioPreference, setPostalAudioPreference, silencePostalSound, type PostalAudioPreference,
} from "./postal-audio";
import styles from "./postal-sound.module.css";

export { postalCue } from "./postal-audio";

const POSTAL_AUDIO_COPY = {
  ru: { label: "Звуки почты", enable: "Включить звуки", volume: "Громкость звуков", preview: "Послушать", note: "Бумага, печати и колокольчики. Громкость винила не меняется.", unavailable: "Звуки почты недоступны в этом браузере." },
  kk: { label: "Пошта дыбыстары", enable: "Дыбыстарды қосу", volume: "Дыбыс деңгейі", preview: "Тыңдау", note: "Қағаз, мөрлер және қоңыраулар. Күйтабақтың дыбыс деңгейі өзгермейді.", unavailable: "Бұл браузерде пошта дыбыстары қолжетімсіз." },
  en: { label: "Postal sounds", enable: "Enable sounds", volume: "Sound effects volume", preview: "Listen", note: "Paper, seals and bells. The record player's volume is unchanged.", unavailable: "Postal sounds are unavailable in this browser." },
} as const;

export function PostalSoundSettings() {
  const { locale } = useProductLocale();
  const t = POSTAL_AUDIO_COPY[locale];
  const [available, setAvailable] = useState<boolean | null>(null);
  const [pref, setPref] = useState<PostalAudioPreference>(DEFAULT_POSTAL_AUDIO);

  useEffect(() => {
    const supported = hasPostalAudio();
    setAvailable(supported);
    if (!supported) return;
    const update = (raw: string | null) => {
      const next = readPostalAudioPreference(raw);
      setPref(next);
      setPostalAudioPreference(next);
    };
    try { update(localStorage.getItem(POSTAL_AUDIO_KEY)); }
    catch { /* The user's choice still works for this page. */ }
    const onStorage = (event: StorageEvent) => {
      if (event.key === POSTAL_AUDIO_KEY || event.key === null) update(event.newValue);
    };
    const unlock = (event: Event) => {
      if (!event.isTrusted || (event instanceof KeyboardEvent && (event.repeat || ["Shift", "Control", "Alt", "Meta", "Escape", "Tab"].includes(event.key)))) return;
      void activatePostalSound();
    };
    const onCue = (event: Event) => {
      if (event instanceof CustomEvent && isPostalCue(event.detail)) postalCue(event.detail);
    };
    const pauseHidden = () => { if (document.hidden) silencePostalSound(); };
    window.addEventListener("storage", onStorage);
    window.addEventListener("santa:postal-cue", onCue);
    window.addEventListener("click", unlock, true);
    window.addEventListener("keydown", unlock, true);
    window.addEventListener("pagehide", silencePostalSound);
    window.addEventListener("blur", silencePostalSound);
    document.addEventListener("visibilitychange", pauseHidden);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("santa:postal-cue", onCue);
      window.removeEventListener("click", unlock, true);
      window.removeEventListener("keydown", unlock, true);
      window.removeEventListener("pagehide", silencePostalSound);
      window.removeEventListener("blur", silencePostalSound);
      document.removeEventListener("visibilitychange", pauseHidden);
      silencePostalSound();
    };
  }, []);

  function change(next: PostalAudioPreference) {
    setPref(next);
    setPostalAudioPreference(next);
    try { localStorage.setItem(POSTAL_AUDIO_KEY, JSON.stringify(next)); }
    catch { /* Keep the setting in memory. */ }
  }

  return <details className={styles.settings}>
    <summary className="switch"><span aria-hidden="true">{pref.enabled ? "[✓]" : "[ ]"}</span> {t.label}</summary>
    <div className={styles.controls}>
      {available === false ? <small>{t.unavailable}</small> : <>
        <label className={styles.check}><input type="checkbox" checked={pref.enabled} disabled={!available} onChange={event => {
          change({ ...pref, enabled: event.currentTarget.checked });
          if (event.currentTarget.checked && event.nativeEvent.isTrusted) void activatePostalSound();
        }} /> <span>{t.enable}</span></label>
        <label className={styles.volume}><span>{t.volume} <output>{Math.round(pref.volume * 100)}%</output></span>
          <input type="range" min="0" max="100" value={Math.round(pref.volume * 100)} disabled={!pref.enabled || !available} onChange={event => {
            change({ ...pref, volume: Number(event.currentTarget.value) / 100 });
            if (event.nativeEvent.isTrusted) void activatePostalSound();
          }} />
        </label>
        <button type="button" className="quiet" disabled={!pref.enabled || pref.volume === 0 || !available} onClick={event => {
          if (event.nativeEvent.isTrusted) void activatePostalSound().then(ready => { if (ready) postalCue("bell"); });
        }}>{t.preview}</button>
        <small>{t.note}</small>
      </>}
    </div>
  </details>;
}
