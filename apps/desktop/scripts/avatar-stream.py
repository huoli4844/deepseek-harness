"""本机千问常驻合成器，只从标准输入接收单句，音频不落盘或联网。"""
import base64
import json
import sys

output = sys.stdout
sys.stdout = sys.stderr
import numpy as np
from mlx_audio.tts.utils import load_model

voices = {'female-pro': 'serena', 'female-classic': 'vivian',
          'male-realistic': 'uncle_fu', 'male-cartoon': 'dylan'}
model = load_model(sys.argv[1])


def generate(text, avatar):
    """按场景选择语气，逐块输出单声道采样。"""
    tone = '像熟悉的同事一样自然地交谈，语气亲切，语速适中，重点清晰。'
    if any(word in text for word in ('逾期', '风险', '紧急', '异常')):
        tone = '认真、镇定地提醒同事，重点略微加重，语速自然。'
    elif text.startswith(('你好', '早上好', '好啦', '太好了')):
        tone = '带着微笑轻快地说，亲切而有活力。'
    for chunk in model.generate(text=text, voice=voices.get(avatar, 'serena'), lang_code='chinese',
                                instruct=tone, temperature=0.7, max_tokens=min(1000, 80 + len(text)*8),
                                stream=True, streaming_interval=0.48):
        samples = np.asarray(chunk.audio, dtype=np.float32).reshape(-1)
        if chunk.sample_rate != 24000 or not np.isfinite(samples).all():
            raise ValueError('无效音频')
        if samples.size:
            yield (np.clip(samples, -1, 1) * 32767).astype('<i2').tobytes()


for _ in generate('你好。', 'female-pro'):
    pass
print('ready', file=output, flush=True)
for line in sys.stdin:
    try:
        request = json.loads(line)
        for pcm in generate(request['text'], request['avatar']):
            print('pcm:' + base64.b64encode(pcm).decode('ascii'), file=output, flush=True)
        print('end', file=output, flush=True)
    except Exception:
        print('error', file=output, flush=True)
