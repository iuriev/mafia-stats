# Расшифровка кусков звука одним процессом (модель грузится один раз), язык определяется для каждого куска:
# речь в клубе то украинская, то русская. Вызывается из whisper.mjs:
#   python whisper_clips.py <audio> <model> <prompt> <from> <to>[,<from> <to>...]  → JSON [{t, text}] в stdout
# Время t — абсолютное, в секундах видео.
import json, subprocess, sys
import numpy as np
import mlx_whisper

SR = 16000
audio, model, prompt, spec = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
clips = [tuple(map(float, c.split('-'))) for c in spec.split(',') if c]
out = []
for a, b in clips:
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-ss', str(a), '-to', str(b), '-i', audio,
                          '-f', 's16le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.int16).astype(np.float32) / 32768.0
    if len(x) < SR:  # меньше секунды — нечего расшифровывать
        continue
    r = mlx_whisper.transcribe(x, path_or_hf_repo=model, language=None, initial_prompt=prompt,
                               condition_on_previous_text=False, hallucination_silence_threshold=2.0, verbose=None)
    for s in r.get('segments', []):
        t = (s.get('text') or '').strip()
        if t:
            out.append({'t': round(a + s['start']), 'text': t})
json.dump(out, sys.stdout, ensure_ascii=False)
