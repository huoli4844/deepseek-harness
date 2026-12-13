/** three.js + three-vrm 场景管理：模型加载、待机动画与口型驱动；不依赖 React 与后台接口。 */
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { VRMLoaderPlugin, VRMUtils, type VRMCore, type VRMHumanBoneName } from '@pixiv/three-vrm'
import { ARM_ROTATION_AXIS_SIGN, MOUTH_SMOOTHING, RELAXED_ARM_ANGLE, blinkProgress, idleBreathOffset, idleSwayAngle, nextBlinkDelayMs } from './avatar-model.ts'

/** 场景对外能力：加载模型、驱动口型、释放资源。 */
export interface AvatarScene {
  readonly loadModel: (source: ArrayBuffer | string) => Promise<void>
  readonly setMouthOpen: (value: number) => void
  readonly dispose: () => void
}

/** 场景内部状态：当前模型、眨眼计划与口型平滑值。 */
interface SceneRuntime {
  readonly renderer: THREE.WebGLRenderer
  readonly scene: THREE.Scene
  readonly camera: THREE.PerspectiveCamera
  readonly loader: GLTFLoader
  readonly resizeObserver: ResizeObserver
  vrm?: VRMCore
  clock: THREE.Clock
  frame?: number
  blinkDelayMs: number
  blinkElapsedMs: number
  mouthTarget: number
  mouthCurrent: number
  disposed: boolean
}

/** 逐帧动画：待机摇摆、呼吸、眨眼与口型平滑都收敛在这一个回调里。 */
function renderFrame(runtime: SceneRuntime): void {
  if (runtime.disposed) return
  runtime.frame = requestAnimationFrame(() => { renderFrame(runtime) })
  const delta = runtime.clock.getDelta()
  const elapsed = runtime.clock.elapsedTime
  const vrm = runtime.vrm
  if (vrm !== undefined) {
    vrm.scene.rotation.y = idleSwayAngle(elapsed)
    vrm.scene.position.y = idleBreathOffset(elapsed)
    advanceBlink(runtime)
    runtime.blinkElapsedMs += delta * 1000
    const closed = blinkProgress(runtime.blinkElapsedMs)
    vrm.expressionManager?.setValue('blink', closed)
    runtime.mouthCurrent += (runtime.mouthTarget - runtime.mouthCurrent) * MOUTH_SMOOTHING
    vrm.expressionManager?.setValue('aa', runtime.mouthCurrent)
    vrm.update(delta)
  }
  runtime.renderer.render(runtime.scene, runtime.camera)
}

/** 眨眼到达周期终点后重新随机下一次间隔。 */
function advanceBlink(runtime: SceneRuntime): void {
  if (runtime.blinkElapsedMs >= runtime.blinkDelayMs) {
    runtime.blinkElapsedMs = 0
    runtime.blinkDelayMs = nextBlinkDelayMs()
  }
}

/** 把标准 T-pose 的双臂收到自然垂放位；模型未提供手臂骨骼时静默跳过。 */
function applyRelaxedPose(vrm: VRMCore): void {
  const humanoid = vrm.humanoid
  const upperArms: Array<[keyof typeof ARM_ROTATION_AXIS_SIGN, VRMHumanBoneName]> = [
    ['left', 'leftUpperArm'], ['right', 'rightUpperArm'],
  ]
  for (const [side, bone] of upperArms) {
    const node = humanoid.getNormalizedBoneNode(bone)
    if (node !== null) node.rotation.z = RELAXED_ARM_ANGLE * ARM_ROTATION_AXIS_SIGN[side]
  }
  const forearms: Array<[keyof typeof ARM_ROTATION_AXIS_SIGN, VRMHumanBoneName]> = [
    ['left', 'leftLowerArm'], ['right', 'rightLowerArm'],
  ]
  for (const [side, bone] of forearms) {
    const node = humanoid.getNormalizedBoneNode(bone)
    if (node !== null) node.rotation.z = RELAXED_ARM_ANGLE * 0.45 * ARM_ROTATION_AXIS_SIGN[side]
  }
}

/** 创建透明背景的形象场景；WebGL 不可用时抛错，由容器降级为文字提示。 */
export function createAvatarScene(canvas: HTMLCanvasElement): AvatarScene {
  const context = canvas.getContext('webgl2') ?? canvas.getContext('webgl')
  if (context === null) throw new Error('当前环境不支持 WebGL')
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, context })
  renderer.setClearColor(0x000000, 0)
  renderer.setPixelRatio(window.devicePixelRatio)
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20)
  camera.position.set(0, 1.05, 2.4)
  camera.lookAt(0, 0.95, 0)
  const hemisphere = new THREE.HemisphereLight(0xffffff, 0x888899, 1.2)
  const directional = new THREE.DirectionalLight(0xffffff, 1.4)
  directional.position.set(1, 2, 2)
  scene.add(hemisphere, directional)
  const loader = new GLTFLoader()
  loader.register(parser => new VRMLoaderPlugin(parser))
  const runtime: SceneRuntime = {
    renderer, scene, camera, loader,
    resizeObserver: new ResizeObserver(() => {
      const parent = canvas.parentElement
      if (parent === null || parent.clientWidth === 0 || parent.clientHeight === 0) return
      renderer.setSize(parent.clientWidth, parent.clientHeight, false)
      camera.aspect = parent.clientWidth / parent.clientHeight
      camera.updateProjectionMatrix()
    }),
    clock: new THREE.Clock(),
    blinkDelayMs: nextBlinkDelayMs(),
    blinkElapsedMs: 0,
    mouthTarget: 0,
    mouthCurrent: 0,
    disposed: false,
  }
  runtime.resizeObserver.observe(canvas.parentElement ?? canvas)
  renderFrame(runtime)
  return {
    /** 加载 VRM 字节或 URL；同一时间只保留一个模型，重复加载先释放旧模型。 */
    loadModel: source => new Promise((resolve, reject) => {
      const finish = (gltf: { userData: Record<string, unknown> }) => {
        if (runtime.disposed) {
          VRMUtils.deepDispose((gltf.userData.vrm as VRMCore).scene)
          resolve()
          return
        }
        const previous = runtime.vrm
        if (previous !== undefined) VRMUtils.deepDispose(previous.scene)
        const vrm = gltf.userData.vrm as VRMCore
        VRMUtils.rotateVRM0(vrm)
        applyRelaxedPose(vrm)
        scene.add(vrm.scene)
        runtime.vrm = vrm
        runtime.blinkElapsedMs = 0
        runtime.blinkDelayMs = nextBlinkDelayMs()
        resolve()
      }
      const fail = (error: unknown) => { reject(error instanceof Error ? error : new Error('模型解析失败')) }
      if (typeof source === 'string') runtime.loader.load(source, finish, undefined, fail)
      else runtime.loader.parse(source, '', finish, fail)
    }),
    /** 设置目标口型开合 0..1；实际值逐帧平滑逼近，避免机械抖动。 */
    setMouthOpen: (value) => {
      runtime.mouthTarget = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0
    },
    /** 停止动画循环并释放 GPU 资源；容器卸载时必须调用。 */
    dispose: () => {
      runtime.disposed = true
      if (runtime.frame !== undefined) cancelAnimationFrame(runtime.frame)
      runtime.resizeObserver.disconnect()
      if (runtime.vrm !== undefined) VRMUtils.deepDispose(runtime.vrm.scene)
      renderer.dispose()
    },
  }
}
