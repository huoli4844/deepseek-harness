"""离线试听数字人音色，使用本机模型和示例文案，不连接工作台或访问业务数据。"""
import os
import wave
from argparse import ArgumentParser
from pathlib import Path
from time import perf_counter

os.environ['HF_HUB_OFFLINE'] = '1'
os.environ['TRANSFORMERS_OFFLINE'] = '1'
ROOT = Path.home() / '.dsh' / 'avatar-tts'
VOICES = {'职业女士': 'serena', '通勤女士': 'vivian', '写实男士': 'uncle_fu', '卡通男士': 'dylan'}
STYLES = {
    '问候': '像见到熟悉的同事一样，带着微笑自然地打招呼，语气亲切，问句结尾微微上扬。',
    '欣喜': '开心地分享一个好消息，声音明亮，带着惊喜和笑意，节奏轻快。',
    '提醒': '认真而关切地提醒对方，语速稍慢，重点词略微加重，保持镇定。',
    '安慰': '放低声音，温柔耐心地安慰朋友，说得慢一点，停顿自然。',
}
GREETING = '早上好呀！今天想先看看待办，还是聊聊工作安排？'


def render(model, role, style, text, output):
    """合并流式音频并记录首块延迟、完整耗时和音频时长。"""
    import numpy as np
    started = perf_counter()
    blocks = []
    for result in model.generate(text=text, voice=VOICES[role], lang_code='chinese',
                                 instruct=STYLES[style], temperature=0.7, max_tokens=400,
                                 stream=True, streaming_interval=0.48):
        samples = np.array(result.audio, dtype=np.float32).reshape(-1)
        if not samples.size:
            continue
        if not blocks:
            first = perf_counter() - started
            rate = result.sample_rate
        blocks.append(samples)
    audio = np.concatenate(blocks)
    if not np.isfinite(audio).all() or np.abs(audio).max() < 0.01:
        raise ValueError('未生成可播放的语音')
    audio *= min(0.065 / np.sqrt(np.mean(audio ** 2)), 0.95 / np.abs(audio).max())
    with wave.open(str(output), 'wb') as wav:
        wav.setparams((1, 2, rate, 0, 'NONE', ''))
        wav.writeframes((np.clip(audio, -1, 1) * 32767).astype('<i2').tobytes())
    print(f'{output.name} 首块 {first:.2f}s，耗时 {perf_counter()-started:.2f}s，时长 {audio.size/rate:.2f}s', flush=True)


def combine(output, name, clips):
    """同组样音间隔短暂停顿，便于连续试听。"""
    with wave.open(str(output / f'{name}.wav'), 'wb') as target:
        for index, clip in enumerate(clips):
            with wave.open(str(output / f'{clip}.wav'), 'rb') as source:
                if index == 0:
                    target.setparams(source.getparams())
                else:
                    target.writeframes(bytes(source.getframerate()))
                target.writeframes(source.readframes(source.getnframes()))


def main():
    """无参数生成对比样音，也支持为选定角色输入自定义短句。"""
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--role', choices=VOICES, default='职业女士')
    parser.add_argument('--style', choices=STYLES, default='问候')
    parser.add_argument('--text')
    args = parser.parse_args()
    if args.text is not None and not 1 <= len(args.text.strip()) <= 60:
        parser.error('试听文案请输入一到六十个字符')
    started = perf_counter()
    from mlx_audio.tts.utils import load_model
    import mlx.core as mx
    model = load_model(str(ROOT / 'model'))
    print(f'加载 {perf_counter()-started:.2f}s', flush=True)
    output = ROOT / 'preview'
    output.mkdir(exist_ok=True)
    if args.text:
        render(model, args.role, args.style, args.text.strip(), output / '自定义.wav')
        return
    for role in VOICES:
        mx.random.seed(42)
        render(model, role, '问候', GREETING, output / f'{role}.wav')
    for style in ('欣喜', '提醒', '安慰'):
        mx.random.seed(42)
        render(model, '职业女士', style, '刚刚收到消息，交付时间已经确认了。我们一起看看吧。', output / f'{style}.wav')
    combine(output, '音色对比', VOICES)
    combine(output, '情绪对比', ['欣喜', '提醒', '安慰'])


if __name__ == '__main__':
    main()
