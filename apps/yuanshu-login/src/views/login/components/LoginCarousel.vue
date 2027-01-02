<template>
  <div class="login-carousel">
    <t-swiper
      ref="carouselRef"
      class="carousel-inner"
      :current="current"
      :autoplay="slides.length > 1"
      :interval="4500"
      :duration="420"
      animation="slide"
      :navigation="slides.length > 1"
      :loop="slides.length > 1"
    >
      <t-swiper-item v-for="(slide, index) in slides" :key="slide.slide_index">
        <div class="carousel-slide" :style="{ background: styleOf(index).bg }">
          <span class="slide-icon" :style="{ background: styleOf(index).iconBg, color: styleOf(index).iconColor }">
            <t-icon :name="styleOf(index).icon" />
          </span>
          <div class="slide-tag">{{ slide.tag }}</div>
          <div class="slide-content">
            <h3>{{ slide.title }}</h3>
            <p>{{ slide.description }}</p>
          </div>
          <div class="slide-stat">
            <span v-for="stat in styleOf(index).stats" :key="stat.label" class="stat-item">
              <strong>{{ stat.value }}</strong>
              <small>{{ stat.label }}</small>
            </span>
          </div>
        </div>
      </t-swiper-item>
    </t-swiper>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import type { OemCarouselSlide } from '@/api/oem-config'

const props = defineProps<{
  slides: readonly OemCarouselSlide[]
}>()

const carouselRef = ref<{ setIndex?: (index: number) => void } | null>(null)
const current = ref(0)

// 后台数据与兜底文案切换时（异步加载完成），把轮播复位到第一页，避免停留在旧索引导致内容裁切。
watch(() => props.slides, async () => {
  current.value = 0
  await nextTick()
  carouselRef.value?.setIndex?.(0)
}, { deep: true })
onMounted(() => { void nextTick(() => { carouselRef.value?.setIndex?.(0) }) })

interface SlideStyle {
  readonly icon: string
  readonly iconColor: string
  readonly iconBg: string
  readonly bg: string
  readonly stats: readonly { value: string; label: string }[]
}

/** 与后台登录页一致的按 slide_index 固定的图标、配色与指标文案；超出范围走兜底。 */
const PRESET: Record<number, SlideStyle> = {
  1: { icon: 'system-application', iconColor: 'var(--td-brand-color)', iconBg: 'color-mix(in srgb, var(--td-brand-color) 18%, transparent)', bg: 'linear-gradient(135deg, color-mix(in srgb, var(--td-brand-color) 10%, transparent), color-mix(in srgb, var(--td-brand-color) 4%, transparent))', stats: [{ value: '6', label: '子系统' }, { value: '9+', label: '核心组件' }, { value: '3', label: '部署模式' }] },
  2: { icon: 'rollback', iconColor: 'var(--td-success-color)', iconBg: 'color-mix(in srgb, var(--td-success-color) 20%, transparent)', bg: 'linear-gradient(135deg, color-mix(in srgb, var(--td-success-color) 10%, transparent), color-mix(in srgb, var(--td-success-color) 4%, transparent))', stats: [{ value: 'N', label: '自治轮次' }, { value: '4D', label: '评估维度' }, { value: '✓', label: '自动重试' }] },
  3: { icon: 'check-circle', iconColor: 'var(--td-warning-color)', iconBg: 'color-mix(in srgb, var(--td-warning-color) 18%, transparent)', bg: 'linear-gradient(135deg, color-mix(in srgb, var(--td-warning-color) 10%, transparent), color-mix(in srgb, var(--td-warning-color) 3%, transparent))', stats: [{ value: '7', label: '核心引擎' }, { value: '✓', label: '决策血缘' }, { value: '✓', label: '幻觉检测' }] },
  4: { icon: 'chat', iconColor: '#6366f1', iconBg: 'color-mix(in srgb, #6366f1 18%, transparent)', bg: 'linear-gradient(135deg, color-mix(in srgb, #6366f1 10%, transparent), color-mix(in srgb, #6366f1 4%, transparent))', stats: [{ value: '11+', label: 'Worker 类型' }, { value: '3', label: '生命周期阶段' }, { value: '✓', label: '安全沙箱' }] },
  5: { icon: 'layers', iconColor: '#06b6d4', iconBg: 'color-mix(in srgb, #06b6d4 18%, transparent)', bg: 'linear-gradient(135deg, color-mix(in srgb, var(--td-brand-color) 10%, transparent), color-mix(in srgb, #06b6d4 6%, transparent))', stats: [{ value: '✓', label: '语义图谱' }, { value: '✓', label: '跨源关联' }, { value: '✓', label: '可演进知识库' }] },
  6: { icon: 'server', iconColor: 'var(--td-error-color)', iconBg: 'color-mix(in srgb, var(--td-error-color) 16%, transparent)', bg: 'linear-gradient(135deg, color-mix(in srgb, var(--td-error-color) 8%, transparent), color-mix(in srgb, var(--td-error-color) 2%, transparent))', stats: [{ value: 'NLQ', label: '自然语言查询' }, { value: '4', label: '安全防线' }, { value: '✓', label: '血缘记录' }] },
  7: { icon: 'layout', iconColor: '#8b5cf6', iconBg: 'color-mix(in srgb, #8b5cf6 18%, transparent)', bg: 'linear-gradient(135deg, color-mix(in srgb, #8b5cf6 10%, transparent), color-mix(in srgb, #8b5cf6 4%, transparent))', stats: [{ value: '20+', label: '预设技能' }, { value: '✓', label: '即插即用' }, { value: '✓', label: '社区共享' }] },
  8: { icon: 'layers', iconColor: '#f59e0b', iconBg: 'color-mix(in srgb, #f59e0b 18%, transparent)', bg: 'linear-gradient(135deg, color-mix(in srgb, #f59e0b 10%, transparent), color-mix(in srgb, #f59e0b 4%, transparent))', stats: [{ value: '丰富', label: '场景模板' }, { value: '✓', label: '一键部署' }, { value: '✓', label: '服务发布' }] },
  9: { icon: 'chart-bubble', iconColor: '#ec4899', iconBg: 'color-mix(in srgb, #ec4899 18%, transparent)', bg: 'linear-gradient(135deg, color-mix(in srgb, #ec4899 10%, transparent), color-mix(in srgb, #ec4899 4%, transparent))', stats: [{ value: '丰富', label: '算法模板' }, { value: '✓', label: '全生命周期' }, { value: '✓', label: '版本控制' }] },
}

const FALLBACK_STYLES: readonly { icon: string; iconColor: string }[] = [
  { icon: 'view-module', iconColor: '#6b7280' },
  { icon: 'dashboard', iconColor: '#0891b2' },
  { icon: 'chart-bar', iconColor: '#7c3aed' },
  { icon: 'usb', iconColor: '#db2777' },
  { icon: 'barcode', iconColor: '#ca8a04' },
]

const styles = computed(() => props.slides.map((slide, index): SlideStyle => {
  const preset = PRESET[slide.slide_index]
  if (preset !== undefined) return preset
  const fallback = FALLBACK_STYLES[index % FALLBACK_STYLES.length]!
  return {
    icon: fallback.icon,
    iconColor: fallback.iconColor,
    iconBg: `color-mix(in srgb, ${fallback.iconColor} 18%, transparent)`,
    bg: `linear-gradient(135deg, color-mix(in srgb, ${fallback.iconColor} 10%, transparent), transparent)`,
    stats: [{ value: '✓', label: '页面 ' + String(slide.slide_index) }],
  }
}))

const EMPTY_STYLE: SlideStyle = { icon: 'view-module', iconColor: '#6b7280', iconBg: '', bg: '', stats: [] }

function styleOf(index: number): SlideStyle {
  return styles.value[index] ?? EMPTY_STYLE
}
</script>

<style scoped lang="less">
.login-carousel {
  position: absolute;
  inset: 0;
  z-index: 1;
  color: var(--login-rail-ink, #f4f7f2);
}

.carousel-inner {
  width: 100%;
  height: 100%;
  overflow: hidden;

  :deep(.t-swiper),
  :deep(.t-swiper__wrap),
  :deep(.t-swiper__content),
  :deep(.t-swiper__container),
  :deep(.t-swiper__container__item) {
    height: 100%;
    border-radius: 0;
  }

  :deep(.t-swiper__arrow) {
    display: none;
  }

  :deep(.t-swiper__navigation) {
    bottom: 22px;
  }

  :deep(.t-swiper__nav .t-swiper__nav-item) {
    width: 8px;
    height: 8px;
    margin: 0 4px;
    border: none;
    border-radius: 50%;
    background: rgb(244 247 242 / 30%);
    transition: all 0.3s;
  }

  :deep(.t-swiper__nav .t-swiper__nav-item.t-is-active) {
    width: 22px;
    border-radius: 4px;
    background: #b9d7a5;
  }
}

.carousel-slide {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: flex-start;
  gap: 10px;
  height: 100%;
  padding: 70px 42px 56px;
  text-align: left;
}

.slide-icon {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 52px;
  border-radius: 14px;
  font-size: 24px;
}

.slide-tag {
  display: inline-block;
  padding: 0 0 7px;
  color: rgb(244 247 242 / 64%);
  font-size: 11px;
  font-weight: 600;
  line-height: 18px;
  letter-spacing: 0.3px;
  border-bottom: 1px solid rgb(244 247 242 / 20%);
}

.slide-content {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  flex-shrink: 0;
  width: 100%;
  max-width: 420px;
  margin-top: 28px;
  padding-bottom: 24px;

  h3 {
    margin: 0 0 12px;
    color: var(--login-rail-ink, #f4f7f2);
    font-size: 24px;
    font-weight: 700;
    line-height: 34px;
  }

  p {
    margin: 0;
    color: var(--login-rail-muted, rgb(244 247 242 / 68%));
    font-size: 14px;
    line-height: 22px;
  }
}

.slide-stat {
  display: flex;
  gap: 24px;
  width: 100%;
  margin-top: auto;
  padding-top: 18px;
  border-top: 1px solid rgb(244 247 242 / 16%);

  .stat-item {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
  }

  strong {
    color: var(--login-rail-ink, #f4f7f2);
    font-size: 15px;
    font-weight: 800;
    line-height: 20px;
  }

  small {
    color: var(--login-rail-muted, rgb(244 247 242 / 68%));
    font-size: 11px;
    line-height: 15px;
    white-space: nowrap;
  }
}

@media (width <= 900px) {
  .login-carousel {
    display: none;
  }
}
</style>
