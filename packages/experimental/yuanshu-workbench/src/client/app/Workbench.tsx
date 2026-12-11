import type { AssistantService } from './assistant-service.ts'
import { useSyncExternalStore } from 'react'
import type { SettingsRuntime, WorkbenchPreferences } from './settings/runtime.ts'
import { useWorkbenchPreferences } from './settings/use-workbench-preferences.ts'
import { workbenchLanding } from './workbench-landing.ts'
import { navigationTargets } from '../navigation/viewmodel.ts'
import { useWorkbenchNavigation } from '../navigation/use-navigation.ts'
import { visibleRoleMenus } from '../core/role-menu-visibility.ts'
import { FloatingAssistantHandles } from './FloatingAssistantHandles.tsx'
import { useFloatingAssistant } from './use-floating-assistant.ts'
import { MaterialCenter } from '../modules/material-center/index.ts'
import { FinanceCenter } from '../modules/finance-center/index.ts'
import { HumanCenter } from '../modules/human-center/index.ts'
import { QualityCenter } from '../modules/quality-center/index.ts'
/**
 * Role-adapted dashboards and shared workspace rendered in a native DSH panel.
 *
 * 本文件是工作台外壳：持有全部共享状态，经 WorkbenchPageContext 下发给各
 * 菜单页面组件（每个导航项对应一个独立 Screen 文件）；自身只负责导航栏、
 * 路由分发、全局弹窗与智能体会话浮窗。
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react'
import { WorkbenchAppearanceContext } from './workbench-appearance.ts'
import { WorkbenchModal } from '../shared/BusinessFormModal.tsx'
import appearance from './workbench-appearance.module.css'
import { PlatformHome } from '../modules/platform-home/PlatformHome.tsx'
import { PersonalPages } from '../modules/personal-pages/index.ts'
import { PersonalWorkspace } from '../modules/personal-workspace/PersonalWorkspace.tsx'
import { FilesScreen } from '../modules/files/FilesScreen.tsx'
import { WorkHomeScreen } from '../modules/work-home/WorkHomeScreen.tsx'
import { DashboardScreen } from '../modules/dashboard/DashboardScreen.tsx'
import { HeaderMetricsContainer } from '../modules/header-metrics/HeaderMetricsContainer.tsx'
import { OpenConsoleButton } from '../modules/console-sso/index.ts'
import { FloatingFeedback } from '../modules/feedback/index.ts'
import { ProjectOpsScreen } from '../modules/project-ops/ProjectOpsScreen.tsx'
import { ProjectSop } from '../modules/project-sop/ProjectSop.tsx'
import { PrioritiesScreen } from '../modules/priorities/PrioritiesScreen.tsx'
import { AgentScreen } from '../modules/agent/AgentScreen.tsx'
import { VersionsScreen } from '../modules/versions/VersionsScreen.tsx'
import { GroupsScreen } from '../modules/groups/GroupsScreen.tsx'
import { AiAssistantScreen } from '../modules/ai-assistant/AiAssistantScreen.tsx'
import { BusinessAnalysisScreen } from '../modules/business-analysis/BusinessAnalysisScreen.tsx'
import { NotificationsScreen } from '../modules/notifications/NotificationsScreen.tsx'
import { TodosCard } from '../modules/todos/TodosCard.tsx'
import { ReportTasks } from '../modules/business-forms/index.ts'
import { TaskWorkScreen } from '../modules/task-work/TaskWorkScreen.tsx'
import { ExecutionSnapshot, MethodCards, MethodChecks } from './page-parts.tsx'
import {
  Button,
  Input,
  IconSettingsOutlineRegular,
  IconSparkleRegular,
  IconLayersOutlineRegular,
  IconChecklistOutlineRegular,
  IconClockOutlineRegular,
  IconPaperclipOutlineRegular,
  IconPanelLeftOutlineRegular,
  IconChevronLeftOutlineRegular,
  IconNewChatOutlineRegular,
  IconFolderOpenRegular,
  IconAgentPresetOutlineRegular,
  IconProjectAddOutlineRegular,
  IconLightOutlineRegular,
  IconDatabaseOutlineRegular,
  IconFullscreenOutlineRegular,
  IconCompactOutlineRegular,
  IconGaugeOutlineRegular,
  IconThinkOutlineRegular,
  IconGoalOutlineRegular,
  IconBranchOutlineRegular,
  IconSlidersTwoOutlineRegular,
  IconUserOutlineRegular,
  IconUsersOutlineRegular,
  IconDataOutlineRegular,
  IconPinOutlineRegular,
  IconFolderCloseRegular,
  IconPlanOutlineRegular,
  IconInspectOutlineRegular,
  IconGlobeOutlineRegular,
  IconCompareSplitOutlineRegular,
  IconAlarmClockOutlineRegular,
  IconEditOutlineRegular,
  IconMicrophoneOutlineRegular,
  IconWorkspaceTreeOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRenderFactories, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { PropsRenderSlots } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionReference } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { WorkspaceId } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { SidebarPanelIconOwnerProps } from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type { RoleId, TaskId, WorkbenchStoreProps } from '../core/model.ts'
import { isOperatorView, NOTIFICATION_IDS } from '../core/model.ts'
import { workbenchVersion } from '../workbench-config.ts'
import type { WorkgroupKind } from '../core/data/workgroup-data.ts'
import type { WorkbenchKey } from '../core/locales/locales.ts'
import { menuLabelFor } from '../core/menu-model.ts'
import { landingForRole } from '../core/position-menus.ts'
import { roleFixtures, roleGroups, roleIds, taskTitles } from '../core/fixtures.ts'
import { methodFor, type MethodStage } from '../core/data/methodology-data.ts'
import { workItemsForRole, positionScenarios, type WorkStatus } from '../core/data/scenario-data.ts'
import { priorityAssignment, priorityItems } from '../core/data/priorities-data.ts'
import { createDemoWorkgroups } from '../core/data/workgroup-data.ts'
import { projectActions, projectById, projectRecords, projectRisks } from '../core/data/project-operations.ts'
import { WorkbenchPageContext, type WorkbenchPageApi } from './page-api.ts'
import { OperatorWorkbench, screenOfView, viewOfScreen } from '../operator/index.ts'
import { ProfileContainer, useIdentity } from '../identity/index.ts'
import { OemBrandMark } from './OemBrand.tsx'
import { RailWorkspaceTree } from './RailWorkspaceTree.tsx'
import { AssistantWorkspaceProvider } from './AssistantWorkspace.tsx'
import {
  SettingsDialog, type WorkbenchSettingsSource,
} from './SettingsDialog.tsx'
import { IntegrationStatusDialog } from './IntegrationStatusDialog.tsx'
import { IntegrationCatalogDialog } from './IntegrationCatalogDialog.tsx'
import { fetchIntegrationStatus, probeIntegration, testIntegration, type IntegrationSnapshot, type IntegrationTarget, type IntegrationTestTarget } from './integration-api.ts'
import {
  CustomerResourcesScreen,
  EquipmentLedgerScreen,
  OrganizationScreen,
  WorkHoursScreen,
  MeetingRoomsScreen,
} from '../modules/business-modules/index.ts'
import { currentWindowMode, switchWindowMode, useWindowMode } from './desktop-window-mode.ts'
import { clearPetVoice, pendingPetVoice, queuePetVoice, requestVoiceInput } from './pet-voice-request.ts'
import { petWorkspace, rememberPetWorkspace } from './pet-workspace.ts'
import { expandPetWindow } from './desktop-window-mode.ts'
import windowCss from './desktop-window-mode.module.css'
import petModeIcon from '../assets/desktop-pet-icons/bot.svg'
import { DesktopPet } from './DesktopPet.tsx'
import { DesktopPetWindow } from './DesktopPetWindow.tsx'
import { useDesktopPetReminder } from './useDesktopPetReminder.ts'
import { clearPetTasks, consumePetTasks, queuePetTasks } from './pet-navigation.ts'
import css from './Workbench.module.css'
import shell from './shell.module.css'

interface WorkbenchInjected {
  readonly openAssistant: (role: string, prompt?: string) => Promise<SessionReference>
  /** 只暂存模板及提示语到指定对话，发送由员工点击。 */
  readonly stageTemplateDraft: (sessionId: SessionId, file: File, prompt: string) => void
  readonly onReturn: () => void
  /** 右栏内切换到指定工作区（打开最近会话或新建），不触发宿主面板跳转；由 apply 闭包注入。 */
  readonly openWorkspace: (workspaceId: WorkspaceId) => Promise<SessionReference | undefined>
  /** 右栏内打开指定会话；由 apply 闭包注入。 */
  readonly openSession: (sessionId: SessionId) => Promise<SessionReference>
  /** 右栏在指定工作区下新建会话（不复用历史会话）；由 apply 闭包注入。 */
  readonly createWorkspaceSession: (workspaceId: WorkspaceId) => Promise<SessionReference>
  /** 重命名工作区（远程 rename，标题必须唯一非空）；由 apply 闭包注入。 */
  readonly renameWorkspace: (workspaceId: WorkspaceId, title: string) => Promise<void>
  /** 资料库面板由工作台统一挂载；缺少 Remote 服务时为空。 */
  readonly onOpenBusinessPanel?: ((target: string) => boolean) | undefined
  readonly isBusinessPanelActive?: ((target: string) => boolean) | undefined
  readonly onOpenDoclib?: (() => void) | undefined
  readonly isDoclibActive?: (() => boolean) | undefined
  /** 插件实例共享的设置状态，避免原生设置和工作台重复同步。 */
  readonly assistantService?: AssistantService
  readonly settingsRuntime?: SettingsRuntime
  /** 设置仓库与已安装插件数据；缺少 Remote 服务时为空。 */
  readonly settings?: WorkbenchSettingsSource | undefined
}
type WorkbenchProps = PropsRuntime<'main'> &
  PropsLocale<'yuanshu.workbench'> &
  WorkbenchStoreProps &
  InjectFace<WorkbenchInjected> &
  PropsRenderFactories &
  PropsRenderSlots<'yuanshu.assistant.conversation'>

/**
 * Reuse the existing layers icon in the DSH global panel list.
 * @param props - Host-owned icon size and selected state.
 * @returns the stock DSH glyph.
 */
export function WorkbenchIcon(props: SidebarPanelIconOwnerProps) {
  return <IconLayersOutlineRegular size={props.size} />
}

/* 菜单图标按业务含义逐项指定，全部来自 ui-primitives 本地打包的 SVG 组件；各项互不重复。 */
const navIcons: Record<string, typeof IconLayersOutlineRegular> = {
  'operator-overview': IconGaugeOutlineRegular,
  'operator-decisions': IconThinkOutlineRegular,
  'operator-projects': IconGoalOutlineRegular,
  'operator-functional': IconSlidersTwoOutlineRegular,
  'operator-evidence': IconPaperclipOutlineRegular,
  profile: IconUserOutlineRegular,
  assistant: IconNewChatOutlineRegular,
  dashboard: IconDataOutlineRegular,
  'business-analysis': IconGaugeOutlineRegular,
  priorities: IconPinOutlineRegular,
  tasks: IconChecklistOutlineRegular,
  calendar: IconClockOutlineRegular,
  groups: IconUsersOutlineRegular,
  files: IconFolderCloseRegular,
  methods: IconPlanOutlineRegular,
  'project-operations': IconBranchOutlineRegular,
  'position-operations': IconInspectOutlineRegular,
  'customer-resources': IconGlobeOutlineRegular,
  'quality-center': IconChecklistOutlineRegular,
  'material-center': IconChecklistOutlineRegular,
  'finance-center': IconCompareSplitOutlineRegular,
  'human-center': IconUsersOutlineRegular,
  'equipment-ledger': IconSettingsOutlineRegular,
  'work-hours': IconAlarmClockOutlineRegular,
  'weekly-daily-reports': IconEditOutlineRegular,
  'meeting-rooms': IconMicrophoneOutlineRegular,
  organization: IconWorkspaceTreeOutlineRegular,
  'work-methods': IconLightOutlineRegular,
  doclib: IconFolderOpenRegular,
}

const inactiveSubscribe = () => () => {}
const inactiveAssistant = () => false

/**
 * Render plugin-owned demonstration data with DSH controls, localization, and state.
 * @param props - Framework selectors, declared actions, locale, and return callback.
 * @returns the workbench main-panel content.
 */
export function Workbench(props: WorkbenchProps) {
  return props.settingsRuntime ? <SharedWorkbench {...props} runtime={props.settingsRuntime} /> : <LocalWorkbench {...props} />
}

function SharedWorkbench(props: WorkbenchProps & { readonly runtime: SettingsRuntime }) {
  const preferences = useSyncExternalStore(props.runtime.preferences.subscribe, props.runtime.preferences.getSnapshot)
  return preferences ? <WorkbenchContent {...props} preferences={preferences} /> : null
}

function LocalWorkbench(props: WorkbenchProps) {
  const preferences = useWorkbenchPreferences(props.settings)
  return <WorkbenchContent {...props} preferences={preferences} />
}

function WorkbenchContent(props: WorkbenchProps & { readonly preferences: WorkbenchPreferences }) {
  const {
    t,
    actions,
    onReturn,
    openAssistant,
    stageTemplateDraft,
    openSession,
    createWorkspaceSession,
    renderSlot,
    renderFactorySlot,
    SessionProvider,
    onOpenDoclib,
    useWorkspaces,
  } = props
  const independentAssistant = useSyncExternalStore(props.assistantService?.active.subscribe ?? inactiveSubscribe,
    props.assistantService?.active.getSnapshot ?? inactiveAssistant)
  const state = props.useStore(s => s)
  useEffect(() => {
    // 恢复已迁移页面时留在岗位工作台，避免点击入口后立即跳往其他插件。
    if (workbenchLanding(state.view) !== state.view) actions.navigate('dashboard')
  }, [state.view, actions])
  useEffect(() => {
    if (currentWindowMode() !== 'workbench') return
    const timer = window.setTimeout(() => {
      if (consumePetTasks()) actions.navigate('tasks')
    }, 0)
    return () => { window.clearTimeout(timer) }
  }, [actions])
  const workspaceSnapshot = useWorkspaces(workspaceState => workspaceState)
  useEffect(() => {
    // 待办事项已并入「我的任务」；旧持久化状态落到 assistant 时迁移过去。
    if (state.view === 'assistant') actions.navigate('tasks')
  }, [state.view, actions])
  useEffect(() => {
    const timer = setInterval(() => { setNow(new Date()) }, 1000)
    return () => { clearInterval(timer) }
  }, [])

  useEffect(() => {
    let alive = true
    let probing = false
    const timer = setInterval(() => {
      if (probing) return
      probing = true
      void probeIntegration().then((snapshot) => {
        if (!alive) return
        setIntegration(snapshot)
        setIntegrationFailed(false)
        const stamps = [snapshot.knowledge.checkedAt, snapshot.api.checkedAt]
          .filter((value): value is string => value !== null)
          .map(value => new Date(value).getTime())
          .filter(value => Number.isFinite(value))
        if (stamps.length > 0) setSyncAt(new Date(Math.max(...stamps)))
      }).catch(() => { if (alive) setIntegrationFailed(true) }).finally(() => { probing = false })
    }, 3_600_000)
    return () => { alive = false; clearInterval(timer) }
  }, [])
  const { role, view } = state
  const liveHome = Object.getOwnPropertyDescriptor(globalThis, '__DSH_YUANSHU_HOME__')?.value === true
  // 线上模式的实际在管项目数：从宿主轻量计数端点后台读取，供「项目管理」徽标统计。
  const [liveProjectCount, setLiveProjectCount] = useState<number>()
  useEffect(() => {
    if (!liveHome) return
    const token = localStorage.getItem('workbench-client-token')
    if (!token) return
    const controller = new AbortController()
    void fetch('/yuanshu-workbench/home?section=project-operations&count=1', {
      headers: { authorization: `Bearer ${token}`, 'X-Active-Tenant': localStorage.getItem('yuanshu-active-tenant') ?? '' },
      signal: controller.signal,
    }).then(async (response) => {
      if (!response.ok) return
      const body = await response.json() as { total?: number }
      if (typeof body.total === 'number') setLiveProjectCount(body.total)
    }).catch(() => undefined)
    return () => { controller.abort() }
  }, [liveHome])
  // 当前登录用户与角色来自后台身份接口；本页只消费视图模型，不直接发请求。
  const identity = useIdentity()
  // AI 中心暂只对 CEO 岗位（公司管理层视角）开放，其他岗位隐藏入口。
  const canSeeAiCenter = role === 'executive'
  const key = `${role}:${state.task}`
  const fixture = roleFixtures[role]
  const [milestoneOpen, setMilestoneOpen] = useState(false)
  const [navOpen, setNavOpen] = useState(false)
  // 左侧菜单栏宽度：可拖拽调整；最小化时收成图标栏，拖窄到 100px 以下自动转图标模式。
  const [navWidth, setNavWidth] = useState(184)
  const [navMinimized, setNavMinimized] = useState(false)
  const [resizingNav, setResizingNav] = useState(false)
  const [expandedMenus, setExpandedMenus] = useState<ReadonlySet<string>>(() => new Set())
  const [query, setQuery] = useState('')
  const [laborLink, setLaborLink] = useState<Parameters<typeof WorkHoursScreen>[0]['initial']>()
  const stage = state.sceneCheckpoints[key]?.stage ?? 0
  const [candidate, setCandidate] = useState(false)
  const [sourceIndex, setSourceIndex] = useState(0)
  const [dialog, setDialog] = useState<'submit' | 'event' | 'source' | 'compare' | 'group' | null>(null)
  const [eventTitle, setEventTitle] = useState('')
  const [selectedVersion, setSelectedVersion] = useState(0)
  const [feedback, setFeedback] = useState('')
  // 右栏宽屏常驻；窄屏默认收起，由顶栏开关以抽屉形式唤出。
  const { assistant, desktopPet, menuPermissions, theme, textSize, resolvedTheme, personalConfig } = props.preferences
  const windowMode = useWindowMode()
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('yuanshu-pet-mode', windowMode.mode === 'pet')
    document.body.classList.toggle('yuanshu-pet-mode', windowMode.mode === 'pet')
    return () => {
      document.documentElement.classList.remove('yuanshu-pet-mode')
      document.body.classList.remove('yuanshu-pet-mode')
    }
  }, [windowMode.mode])
  const [voiceNotice, setVoiceNotice] = useState('')
  const [petWindowError, setPetWindowError] = useState('')
  const [petVoiceOpen, setPetVoiceOpen] = useState(false)
  const [petVoicePending, setPetVoicePending] = useState<'dialogue' | 'dictation' | null>(null)
  const petVoiceStarting = useRef(false)
  const desktopPetTodos = useDesktopPetReminder(desktopPet.preferences.enabled || windowMode.mode === 'pet')
  const { placement, openOnEdge, closeOnKnowledge } = assistant.preferences
  const [assistantRailOpen, setAssistantRailOpen] = useState(true)
  const [assistantExpanded, setAssistantExpanded] = useState(false)
  const [assistantReference, setAssistantReference] = useState<SessionReference>()
  useEffect(() => {
    if (assistantReference !== undefined) rememberPetWorkspace(workspaceSnapshot, assistantReference.sessionId)
  }, [workspaceSnapshot, assistantReference])
  useEffect(() => {
    const mode = petVoicePending
    if (windowMode.mode !== 'pet' || !petVoiceOpen || assistantReference === undefined || mode === null) return
    let attempts = 0
    const timer = window.setInterval(() => {
      if (requestVoiceInput(assistantReference.sessionId, mode)) {
        window.clearInterval(timer)
        setPetVoicePending(null)
        setVoiceNotice(mode === 'dialogue' ? '录音结束后自动发送。' : '录音结束后可检查文字，再手动发送。')
        return
      }
      attempts++
      if (attempts >= 20) {
        window.clearInterval(timer)
        setPetVoicePending(null)
        setPetWindowError('语音输入插件未就绪，请在设置中启用后重试。')
      }
    }, 250)
    return () => { window.clearInterval(timer) }
  }, [windowMode.mode, petVoiceOpen, assistantReference, petVoicePending])
  const startPetVoice = (action: 'dialogue' | 'dictation') => {
    if (petVoiceStarting.current) return
    petVoiceStarting.current = true
    setPetWindowError('')
    void (async () => {
      try {
        await expandPetWindow(true)
        setPetVoiceOpen(true)
        let reference = assistantReference
        if (reference === undefined) {
          const workspaceId = petWorkspace(workspaceSnapshot)
          reference = workspaceId === undefined
            ? await openAssistant(role)
            : await createWorkspaceSession(workspaceId)
          setAssistantReference(reference)
        }
        setPetVoicePending(action)
      } catch (error) {
        setPetVoicePending(null)
        setPetWindowError(error instanceof Error ? error.message : '无法启动桌宠语音')
        void expandPetWindow(false).catch(() => {})
        setPetVoiceOpen(false)
      } finally { petVoiceStarting.current = false }
    })()
  }
  useEffect(() => {
    if (windowMode.mode !== 'pet') return
    const action = pendingPetVoice()
    if (action === null) return
    if (workspaceSnapshot.phase === 'pending' && workspaceSnapshot.state !== 'error') return
    clearPetVoice()
    startPetVoice(action)
  }, [windowMode.mode, workspaceSnapshot.phase, workspaceSnapshot.state])
  const [assistantLoading, setAssistantLoading] = useState(false)
  const [assistantError, setAssistantError] = useState(false)
  const [assistantTab, setAssistantTab] = useState<'chat' | 'risk' | 'advice'>('chat')
  const [assistantFull, setAssistantFull] = useState(false)
  useEffect(() => {
    if (state.view === 'doclib' && closeOnKnowledge) {
      setAssistantRailOpen(false)
      setAssistantExpanded(false)
      setAssistantFull(false)
    }
  }, [state.view, closeOnKnowledge])
  const [assistantWidth, setAssistantWidth] = useState(320)
  const [resizingRail, setResizingRail] = useState(false)
  // 主区总宽：用于判断内容页是否被挤到 150px 以下（是则整页隐藏）。
  const [rootWidth, setRootWidth] = useState(0)
  const [settingsOpen, setSettingsOpen] = useState(false)
  // 数据同步状态：顶栏图标弹窗读取，定时六十分钟刷新；测试成功才更新同步时间。
  const [integrationOpen, setIntegrationOpen] = useState(false)
  const [integrationDetails, setIntegrationDetails] = useState<IntegrationTarget | null>(null)
  const [integration, setIntegration] = useState<IntegrationSnapshot | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [integrationTesting, setIntegrationTesting] = useState<IntegrationTestTarget | null>(null)
  const [integrationFailed, setIntegrationFailed] = useState(false)
  const [syncAt, setSyncAt] = useState(() => new Date())
  const syncTime = syncAt.toLocaleTimeString(undefined, { hour12: false })
  useEffect(() => {
    if (!independentAssistant || assistantReference) props.settingsRuntime?.session.set(assistantReference?.sessionId)
  }, [props.settingsRuntime, assistantReference?.sessionId, independentAssistant])
  // 顶栏时钟：本组件内部定时刷新，不订阅任何外部状态。
  const [now, setNow] = useState(() => new Date())
  const clockTime = now.toLocaleTimeString(undefined, { hour12: false })
  const clockDate = now.toLocaleDateString(undefined, { month: '2-digit', day: '2-digit', weekday: 'short' })

  // 接入状态：弹窗打开时每三秒读取账号状态；关闭后连通时每六十分钟刷新，未连通时十五秒重试。
  useEffect(() => {
    let alive = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const load = async () => {
      let next: number
      try {
        const snapshot = await fetchIntegrationStatus()
        if (!alive) return
        setIntegration(snapshot)
        setIntegrationFailed(false)
        const stamps = [
          snapshot.knowledge.connected ? snapshot.knowledge.checkedAt : null,
          snapshot.api.connected ? snapshot.api.checkedAt : null,
        ]
          .filter((value): value is string => value !== null)
          .map(value => new Date(value).getTime())
          .filter(value => Number.isFinite(value))
        if (stamps.length > 0) setSyncAt(new Date(Math.max(...stamps)))
        next = integrationOpen ? 3000 : snapshot.knowledge.connected && snapshot.api.connected ? 3_600_000 : 15_000
      } catch {
        if (!alive) return
        setIntegrationFailed(true)
        next = 15_000
      }
      timer = setTimeout(() => { void load() }, next)
    }
    void load()
    return () => {
      alive = false
      if (timer !== undefined) clearTimeout(timer)
    }
  }, [integrationOpen])

  /** 手动测试一项接入；只有成功回执才刷新顶栏同步时间。 */
  const runIntegrationTest = (target: IntegrationTestTarget, sync = false) => {
    setSyncing(sync)
    setIntegrationTesting(target)
    void testIntegration(target, sync).then((snapshot) => {
      setIntegration(snapshot)
      setIntegrationFailed(false)
      const succeeded = target === 'knowledge' ? snapshot.knowledge.connected : snapshot.api.connected
      const at = target === 'knowledge' ? snapshot.knowledge.checkedAt : snapshot.api.checkedAt
      if (succeeded && at !== null) setSyncAt(new Date(at))
    }).catch(() => { setIntegrationFailed(true) }).finally(() => { setIntegrationTesting(null) })
  }
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'role'>('role')
  const [activePriorityId, setActivePriorityId] = useState<string>()
  const [activePriorityRole, setActivePriorityRole] = useState<RoleId>(role)
  const [agentProgress, setAgentProgress] = useState(0)
  const [agentStatus, setAgentStatus] = useState<'ready' | 'running' | 'awaitingApproval' | 'approved'>('ready')
  const [agentDraft, setAgentDraft] = useState('')
  const [groupMessageDraft, setGroupMessageDraft] = useState('')
  const [groupAssignmentDraft, setGroupAssignmentDraft] = useState('')
  const [groupAssignmentRole, setGroupAssignmentRole] = useState<RoleId>(role)
  const [groupAssignmentTask, setGroupAssignmentTask] = useState<TaskId>(state.task)
  const [groupInviteRole, setGroupInviteRole] = useState<RoleId>(role)
  const [newGroupName, setNewGroupName] = useState('')
  const [newGroupKind, setNewGroupKind] = useState<WorkgroupKind>('project')
  const [newGroupMembers, setNewGroupMembers] = useState<RoleId[]>([role])
  const [newGroupInviteRole, setNewGroupInviteRole] = useState<RoleId>(roleIds.find(id => id !== role) ?? role)
  const [selectedProjectId, setSelectedProjectId] = useState('controller')
  const [projectChangeId, setProjectChangeId] = useState<string>()
  const [projectFocusId, setProjectFocusId] = useState<string>()
  const [groupFocusId, setGroupFocusId] = useState<number>()
  const [decisionChoice, setDecisionChoice] = useState<Record<string, string>>({})
  const [acceptanceEvidence, setAcceptanceEvidence] = useState<Record<string, string>>({})
  const rootRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const autoSessionRole = useRef<string>(undefined)
  const resizeStart = useRef<{ x: number; width: number; max: number }>(undefined)
  useEffect(() => {
    if (view !== 'project-operations' || projectFocusId === undefined) return
    const record = document.getElementById(projectFocusId)
    if (record === null || !contentRef.current?.contains(record)) return
    record.focus({ preventScroll: true })
    if (typeof record.scrollIntoView === 'function') record.scrollIntoView({ block: 'start' })
  }, [view, projectFocusId])
  useEffect(() => {
    if (view !== 'groups' || groupFocusId === undefined) return
    const record = contentRef.current?.querySelector<HTMLElement>(`#delivery-${groupFocusId}`)
    record?.focus({ preventScroll: true })
    if (typeof record?.scrollIntoView === 'function') record.scrollIntoView({ block: 'nearest' })
  }, [view, groupFocusId])
  const draft = state.drafts[key]
  const practice = methodFor(role, state.task)
  const method = practice.method
  const initial = t('guide.draftTemplate', {
    task: t(taskTitles[state.task]), method: t(method.title), output: t(practice.output), acceptance: t(practice.acceptance),
  })
  const suggestedStructure = t('guide.candidateTemplate', {
    task: t(taskTitles[state.task]), inputs: t(practice.inputs), output: t(practice.output), acceptance: t(practice.acceptance),
  })
  const execution = draft?.execution ?? { evidence: '', analysis: '', checked: [] }
  const text = draft?.text ?? initial
  const versions = draft?.versions ?? [{ number: 1, text: initial, execution }]
  const methodReady = execution.checked.length === 4 && execution.evidence.trim() !== '' && execution.analysis.trim() !== '' && text.trim() !== ''
  const currentTitle = t(taskTitles[state.task])
  const workItems = workItemsForRole(role)
  const workStatus = (id: string, fallback: WorkStatus) => state.workStatuses[id] ?? fallback
  const openWorkItems = workItems.filter(item => workStatus(item.id, item.status) !== 'done')
  const groups = state.workgroups ?? createDemoWorkgroups()
  const activeGroup = groups.find(group => group.id === state.activeGroupId) ?? groups[0]
  const activeGroupFollowUps = state.followUps.filter(item => item.groupId === activeGroup?.id)
  const positionCase = role === 'project' ? undefined : state.positionCases?.[role]
  const positionDelivery = state.followUps.find(item => item.positionCase !== undefined && item.positionCase === role)
  const incomingPositionDeliveries = state.followUps.filter(item =>
    item.groupId !== undefined && item.role === role && !item.done)
  const legacyFollowUps = state.followUps.filter(item => item.groupId === undefined)
  const groupAssignmentWorkItem = workItems.find(item => item.task === groupAssignmentTask) ?? workItems[0]
  const groupInviteChoices = activeGroup?.members === undefined ? roleIds : roleIds.filter(id => !activeGroup.members.includes(id))
  const selectedGroupInviteRole = groupInviteChoices.includes(groupInviteRole) ? groupInviteRole : groupInviteChoices[0]
  const newGroupInviteChoices = roleIds.filter(id => !newGroupMembers.includes(id))
  const selectedNewGroupInviteRole = newGroupInviteChoices.includes(newGroupInviteRole) ? newGroupInviteRole : newGroupInviteChoices[0]
  const activePriority = priorityItems.find(item => item.id === activePriorityId)
  const activeAssignment = activePriority === undefined ? undefined : priorityAssignment(activePriority, activePriorityRole)
  const agentScenario = activeAssignment === undefined ? undefined : positionScenarios[activeAssignment.role][activeAssignment.kpiIndex]
  const currentWorkItem = workItems.find(item => item.task === state.task)
  const currentWorkStatus = currentWorkItem === undefined ? undefined : workStatus(currentWorkItem.id, currentWorkItem.status)
  const taskDeliveries = view === 'work' ? state.followUps.filter(item =>
    item.workItemId === key && item.groupId !== undefined && item.projectActionId === undefined && item.positionCase === undefined) : []
  const unread = NOTIFICATION_IDS.filter(id => !state.read.includes(id)).length
  const statusLabel = (status: WorkStatus) => t(({
    attention: 'status.attention', inProgress: 'status.inProgress', waiting: 'status.waiting',
    review: 'status.review', done: 'status.done',
  } as const)[status])
  const projectStatusLabel = (status: 'healthy' | 'watch' | 'critical') => t(`project.status.${status}`)
  const projectRecordStatus = (id: string) => state.projectOps?.[id] ?? 'open'
  const projectRecordStatusLabel = (id: string) => t(`project.recordStatus.${projectRecordStatus(id)}`)
  const title = view === 'work'
    ? currentTitle
    : view === 'agent'
      ? t('agent.title')
      : view === 'versions'
        ? t('versions.pageTitle')
        : view === 'personal-pages' ? t('personalPages.nav')
          : view === 'ai-assistant' ? t('module.aiAssistant')
            : view === 'business-analysis' ? t('module.businessAnalysis')
              : t(view === 'team' ? 'nav.groups' : menuLabelFor(view) ?? 'nav.assistant')
  // 菜单按岗位画像组装：公共项恒定，业务应用随岗位原型、置顶与隐藏变化。
  const menuSections = visibleRoleMenus(menuPermissions.enforced,
    [...identity.user.roleCodes, ...identity.user.roles],
    identity.profile.filter(entry => entry.id === 'position' && entry.field.tier === 'live').flatMap(entry => entry.field.value ? [entry.field.value] : []),
    identity.user.tier === 'live' && identity.fetchedAt !== undefined)
  const visibleBusinessIds = menuSections.find(section => section.id === 'business')?.entries
    .flatMap(entry => [entry.id, ...(entry.children ?? []).map(child => child.id)]) ?? []
  const allBusinessIds = visibleRoleMenus(false, [], [], false).find(section => section.id === 'business')?.entries
    .flatMap(entry => [entry.id, ...(entry.children ?? []).map(child => child.id)]) ?? []
  const hiddenCurrentView = menuPermissions.enforced && allBusinessIds.includes(view) && !visibleBusinessIds.includes(view)
  useEffect(() => { if (hiddenCurrentView) actions.navigate('dashboard') }, [hiddenCurrentView, actions])
  const startAssistantSession = (prompt?: string, sessionKey: string = role) => {
    setAssistantLoading(true)
    setAssistantError(false)
    void openAssistant(sessionKey, prompt)
      .then(setAssistantReference)
      .catch(() => { setAssistantError(true) })
      .finally(() => { setAssistantLoading(false) })
  }
  const openRoleConversation = (prompt?: string, sessionKey: string = role) => {
    if (props.assistantService?.active.getSnapshot()) { props.assistantService.request(prompt, sessionKey); return }
    setAssistantRailOpen(true)
    setAssistantExpanded(true)
    startAssistantSession(prompt, sessionKey)
  }
  const prepareTemplateDraft = useCallback(async (file: File, prompt: string, signal: AbortSignal) => {
    const reference = assistantReference ?? await openAssistant(role)
    if (signal.aborted) return
    setAssistantReference(reference)
    setAssistantRailOpen(true)
    setAssistantExpanded(true)
    setAssistantTab('chat')
    stageTemplateDraft(reference.sessionId, file, prompt)
  }, [assistantReference, openAssistant, role, stageTemplateDraft])
  // 桌面端进入工作台即为当前岗位建立原生会话，右栏直接显示 DSH 默认对话界面。
  // 首次打开软件时后台连接与会话服务常未就绪，首调容易失败：
  // 这里失败后自动重试（间隔 3 秒、最多 3 次），期间保持加载态；仍失败才显示错误横幅。
  useEffect(() => {
    if (independentAssistant || !liveHome || windowMode.mode === 'pet') return
    if (autoSessionRole.current === role) return
    autoSessionRole.current = role
    let attempt = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    const attemptSession = async () => {
      // 归属校验兼作取消标志：岗位已切换或 effect 已清理（current 置回 undefined）则中止。
      if (autoSessionRole.current !== role) return
      attempt += 1
      setAssistantLoading(true)
      setAssistantError(false)
      try {
        const reference = await openAssistant(role)
        if (autoSessionRole.current !== role) return
        setAssistantReference(reference)
        setAssistantLoading(false)
      } catch {
        if (autoSessionRole.current !== role) return
        if (attempt < 3) {
          timer = setTimeout(() => { void attemptSession() }, 3000)
        } else {
          setAssistantError(true)
          setAssistantLoading(false)
        }
      }
    }
    void attemptSession()
    return () => {
      autoSessionRole.current = undefined
      clearTimeout(timer)
    }
  }, [role, liveHome, windowMode.mode, independentAssistant])
  // 开始拖拽右栏：上限取导航栏右侧的全部可用宽度，让两侧都能被完全挤占。
  const beginRailResize = (event: ReactPointerEvent): void => {
    event.preventDefault()
    const root = rootRef.current
    const nav = root?.querySelector<HTMLElement>(`.${css.navigation}`)
    const available = (root?.clientWidth ?? 0) - (nav?.offsetWidth ?? 0)
    resizeStart.current = { x: event.clientX, width: assistantWidth, max: available > 0 ? available : 560 }
    setResizingRail(true)
  }
  // 右栏与内容区之间的拖拽分隔条：调整问答栏宽度，拖窄到 150px 以下直接收起整栏。
  useEffect(() => {
    if (!resizingRail) return
    const handleMove = (event: PointerEvent) => {
      const start = resizeStart.current
      if (start === undefined) return
      const next = Math.min(start.max, Math.max(0, start.width + (start.x - event.clientX)))
      if (next < 150) {
        setAssistantRailOpen(false)
        setAssistantExpanded(false)
        setAssistantFull(false)
        return
      }
      setAssistantWidth(next)
    }
    const handleUp = () => {
      resizeStart.current = undefined
      setResizingRail(false)
    }
    window.addEventListener('pointermove', handleMove)
    window.addEventListener('pointerup', handleUp)
    return () => {
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', handleUp)
    }
  }, [resizingRail])
  // 菜单栏与内容区之间的拖拽分隔条：调整菜单宽度；最小化状态往右拖即恢复。
  const beginNavResize = (event: ReactPointerEvent): void => {
    event.preventDefault()
    const root = rootRef.current
    const rail = placement === 'floating' ? 0 : root?.querySelector<HTMLElement>(`.${shell.assistantRail}`)?.offsetWidth ?? 0
    const navMaxWidth = (root?.clientWidth ?? 0) - rail - 64
    // 菜单栏最宽 200px：在内容区可用宽度和上限之间取小，避免拖得过宽挤压工作区。
    resizeStart.current = { x: event.clientX, width: navMinimized ? 64 : navWidth, max: Math.min(200, Math.max(184, navMaxWidth)) }
    setResizingNav(true)
  }
  useEffect(() => {
    if (!resizingNav) return
    const handleMove = (event: PointerEvent) => {
      const start = resizeStart.current
      if (start === undefined) return
      const next = Math.min(start.max, Math.max(64, start.width + (event.clientX - start.x)))
      if (navMinimized && next > 72) setNavMinimized(false)
      setNavWidth(next)
    }
    const handleUp = () => {
      resizeStart.current = undefined
      setResizingNav(false)
    }
    window.addEventListener('pointermove', handleMove)
    window.addEventListener('pointerup', handleUp)
    return () => {
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', handleUp)
    }
  }, [resizingNav, navMinimized])
  // 主区总宽测量：内容页可用宽度小于 150px 时整页隐藏，让菜单栏占满。
  useEffect(() => {
    const root = rootRef.current
    if (root === null) return
    const observer = new ResizeObserver((entries) => { setRootWidth(entries[0]?.contentRect.width ?? 0) })
    observer.observe(root)
    return () => { observer.disconnect() }
  }, [])
  const navIconOnly = navMinimized || navWidth < 100
  const navEffective = navMinimized ? 64 : navWidth
  const narrowRail = rootWidth > 0 && rootWidth <= 1180
  const floatingAssistant = useFloatingAssistant(placement === 'floating' && !assistantFull && windowMode.mode === 'workbench')
  const requestIndependentAssistant = useCallback(() => { props.assistantService?.request() }, [props.assistantService])
  const railVisible = !independentAssistant && assistantRailOpen && (placement === 'floating' || !narrowRail || assistantExpanded || assistantFull)
  const dockedWidth = narrowRail ? Math.min(assistantWidth, rootWidth * 0.55) : assistantWidth
  const pointerInAssistant = useRef(false)
  useEffect(() => {
    if (!railVisible) pointerInAssistant.current = false
  }, [railVisible])
  const closeAssistantRail = () => {
    pointerInAssistant.current = false
    setAssistantRailOpen(false)
    setAssistantExpanded(false)
    setAssistantFull(false)
  }
  const autoHideAssistant = assistant.preferences.hideOnLeave && railVisible && !resizingRail
  const railEffective = railVisible && !assistantFull && placement === 'embedded' ? dockedWidth : 0
  // 窄窗口（≤900px）时菜单栏是抽屉浮层，不占内容宽度。
  const navConsumed = rootWidth > 0 && rootWidth <= 900 ? 0 : navEffective
  const contentHidden = rootWidth > 0 && rootWidth - navConsumed - railEffective < 150
  const toggleAssistantRail = () => {
    if (props.assistantService?.active.getSnapshot()) { props.assistantService.request(); return }
    setAssistantExpanded(!railVisible)
    setAssistantRailOpen(!railVisible)
    setAssistantFull(false)
  }
  // 点击顶栏时间：交给系统日历协议；桌面端 window-open 处理器会转成 openExternal。
  const openSystemCalendar = () => {
    if (typeof window.open !== 'function') return
    window.open('ical://', '_blank', 'noopener')
  }
  const selectView = (next: typeof view) => {
    if (next === 'work-methods' || next === 'calendar' || next === 'weekly-daily-reports' || next === 'project-operations' || next === 'material-center' || next === 'quality-center' || next === 'finance-center' || next === 'human-center' || next === 'tasks') { if (props.onOpenBusinessPanel?.(next) === true) return }
    setLaborLink(undefined)
    actions.navigate(next)
    setProjectFocusId(undefined)
    setGroupFocusId(undefined)
    setNavOpen(false)
    setFeedback('')
    if (contentRef.current !== null) contentRef.current.scrollTop = 0
  }
  const navigateFromAssistant = useCallback((target: string) => {
    const entry = navigationTargets(menuSections, t).find(item => item.id === target)
    if (!entry) return
    const menuView = menuSections.flatMap(section => section.entries).find(item => item.id === target)?.id
    if (target === 'work-methods' || target === 'calendar' || target === 'weekly-daily-reports' || target === 'procurement-center' || target === 'project-operations' || target === 'material-center' || target === 'quality-center' || target === 'finance-center' || target === 'human-center' || target === 'tasks') {
      props.onOpenBusinessPanel?.(target)
    }
    else if (target === 'doclib') onOpenDoclib?.()
    else if (target === 'project-operations' || target === 'personal-pages') actions.navigate(target)
    else if (menuView) actions.navigate(menuView)
    setNavOpen(false)
    if (contentRef.current) contentRef.current.scrollTop = 0
  }, [actions, menuSections, t, onOpenDoclib, props.onOpenBusinessPanel])
  const navigation = useWorkbenchNavigation(assistantReference?.sessionId, navigationTargets(menuSections, t),
    view, navigateFromAssistant, target => (target === 'doclib' && props.isDoclibActive?.() === true) || props.isBusinessPanelActive?.(target) === true)
  const selectPosition = (next: RoleId) => {
    actions.changeRole(next)
    selectView(landingForRole(next))
    // 切岗位后旧会话属于上一岗位，清空并回到问答栏的问候态。
    setAssistantReference(undefined)
    setAssistantError(false)
    setQuery('')
    setCandidate(false)
    setSelectedVersion(0)
  }
  const openWorkgroup = (id: string, deliveryId?: number) => {
    actions.selectWorkgroup(id)
    selectView('groups')
    setGroupFocusId(deliveryId)
  }
  const openProjectRecord = (projectId: string, recordId: string, expandChange = false) => {
    setSelectedProjectId(projectId)
    setProjectChangeId(expandChange ? recordId : undefined)
    selectView('project-operations')
    setProjectFocusId(recordId)
  }
  const openTask = (id: TaskId, targetStage?: MethodStage) => {
    const taskKey = `${role}:${id}`
    actions.openTask(id)
    if (targetStage !== undefined) actions.setSceneStage(taskKey, targetStage)
    setCandidate(false)
    setFeedback('')
    setNavOpen(false)
    if (contentRef.current !== null) contentRef.current.scrollTop = 0
  }
  const setWorkStage = (next: MethodStage) => {
    actions.setSceneStage(key, next)
  }
  const openScenario = (kpiIndex: 0 | 1 | 2 | 3, id: TaskId) => {
    const item = workItems.find(entry => entry.task === id)
    if (item !== undefined && workStatus(item.id, item.status) === 'attention') actions.setWorkStatus(item.id, 'inProgress')
    openTask(id)
    actions.setSceneKpi(`${role}:${id}`, kpiIndex)
    setCandidate(state.drafts[`${role}:${id}`] === undefined)
  }
  const openPriority = (item: typeof priorityItems[number]) => {
    const assignment = priorityAssignment(item, role) ?? item.assignments[0]
    if (assignment === undefined) return
    const scenario = positionScenarios[assignment.role][assignment.kpiIndex]
    if (scenario === undefined) return
    actions.changeRole(assignment.role)
    setActivePriorityId(item.id)
    setActivePriorityRole(assignment.role)
    setAgentProgress(0)
    setAgentStatus('ready')
    setAgentDraft(t(item.action))
    selectView('agent')
  }
  const advanceAgent = () => {
    if (agentStatus === 'ready') {
      setAgentProgress(1)
      setAgentStatus('running')
      return
    }
    if (agentStatus !== 'running' || agentProgress >= 4) return
    const nextProgress = agentProgress + 1
    setAgentProgress(nextProgress)
    if (nextProgress === 4) setAgentStatus('awaitingApproval')
  }
  const approveAgent = () => {
    if (agentScenario === undefined || agentDraft.trim() === '') return
    actions.setWorkStatus(agentScenario.workItemId, 'inProgress')
    setAgentStatus('approved')
  }
  const openGroupDialog = () => {
    setNewGroupName('')
    setNewGroupKind('project')
    setNewGroupMembers([role])
    setNewGroupInviteRole(roleIds.find(id => id !== role) ?? role)
    setDialog('group')
  }
  const createGroup = () => {
    const name = newGroupName.trim()
    if (name === '' || newGroupMembers.length === 0) return
    const nextId = (state.workgroups ?? []).filter(group => group.id.startsWith('local-')).length + 1
    actions.createWorkgroup(name, newGroupKind, newGroupMembers)
    actions.selectWorkgroup(`local-${nextId}`)
    setDialog(null)
  }
  const assignProjectAction = (item: typeof projectActions[number]) => {
    const groupId = item.projectId === 'controller' ? 'project-validation' : `project-${item.projectId}`
    const workItemId = `project:${roleFixtures.project.tasks[1]}`
    const taskText = t(item.title)
    actions.ensureProjectGroup(groupId, t(projectById(item.projectId).name), item.owner)
    if (!state.followUps.some(followUp => followUp.projectActionId === item.id)) {
      actions.addFollowUp(workItemId, item.owner, taskText, groupId, item.id)
      actions.addWorkgroupMessage(groupId, 'human', taskText, 'assignment', false, item.owner)
    }
    actions.selectWorkgroup(groupId)
    selectView('groups')
  }
  const sendGroupMessage = () => {
    if (activeGroup === undefined || groupMessageDraft.trim() === '') return
    const message = groupMessageDraft.trim()
    actions.addWorkgroupMessage(activeGroup.id, 'human', message, 'message', false)
    for (const member of activeGroup.members.slice(0, 3)) {
      actions.addWorkgroupMessage(
        activeGroup.id,
        member,
        t('groups.agentReply', { focus: t(`${member}.focus`) }),
        'message',
        true,
      )
    }
    setGroupMessageDraft('')
  }
  const assignGroupWork = () => {
    if (activeGroup === undefined || groupAssignmentDraft.trim() === '') return
    const owner = activeGroup.members.includes(groupAssignmentRole) ? groupAssignmentRole : activeGroup.members[0]
    if (owner === undefined || groupAssignmentWorkItem === undefined) return
    actions.addWorkgroupMessage(activeGroup.id, 'human', groupAssignmentDraft.trim(), 'assignment', false, owner)
    actions.addFollowUp(groupAssignmentWorkItem.id, owner, groupAssignmentDraft.trim(), activeGroup.id)
    actions.setWorkStatus(groupAssignmentWorkItem.id, 'waiting')
    setGroupAssignmentDraft('')
  }

  // 下发给各菜单页面组件的共享上下文；字段清单见 WorkbenchPageApi。
  const page: WorkbenchPageApi = {
    t, state, actions, role, view, fixture, taskKey: key,
    openBotTeam: onReturn,
    draft, execution, text, versions, initial, suggestedStructure, methodReady, currentTitle, method, practice, stage,
    workItems, workStatus, openWorkItems, groups, activeGroup, activeGroupFollowUps, legacyFollowUps,
    positionCase, positionDelivery, incomingPositionDeliveries, unread, taskDeliveries,
    currentWorkItem, currentWorkStatus, sourceMetric: state.sceneCheckpoints[key]?.kpiIndex ?? currentWorkItem?.sourceMetricIndex,
    activePriority, activeAssignment, agentScenario, groupAssignmentWorkItem, groupInviteChoices, selectedGroupInviteRole,
    statusLabel, projectStatusLabel, projectRecordStatus, projectRecordStatusLabel,
    selectView, openBusinessPanel: target => props.onOpenBusinessPanel?.(target),
    selectPosition, openWorkgroup, openProjectRecord, openTask, setWorkStage, openScenario, openPriority,
    advanceAgent, approveAgent, openGroupDialog, createGroup, assignProjectAction, sendGroupMessage, assignGroupWork,
    openRoleConversation,
    query, setQuery, milestoneOpen, setMilestoneOpen, candidate, setCandidate, sourceIndex, setSourceIndex,
    dialog, setDialog, selectedVersion, setSelectedVersion, feedback, setFeedback,
    priorityFilter, setPriorityFilter, agentProgress, setAgentProgress, agentStatus, setAgentStatus, agentDraft, setAgentDraft,
    groupMessageDraft, setGroupMessageDraft, groupAssignmentDraft, setGroupAssignmentDraft,
    groupAssignmentRole, setGroupAssignmentRole, groupAssignmentTask, setGroupAssignmentTask,
    groupInviteRole, setGroupInviteRole, selectedProjectId, setSelectedProjectId,
    projectChangeId, setProjectChangeId, projectFocusId, setProjectFocusId,
    decisionChoice, setDecisionChoice, acceptanceEvidence, setAcceptanceEvidence,
  }
  const appearanceClasses = appearance.theme ?? ''
  const panel = (
    <div className={css.surface} aria-label={t('panel')}>
      <WorkbenchPageContext.Provider value={page}>
        <div
          ref={rootRef}
          className={[css.root, appearanceClasses, windowMode.mode === 'chat' ? windowCss.chatRoot : ''].join(' ')}
          onMouseMove={!openOnEdge || railVisible || settingsOpen ? undefined : (event) => {
            if (event.buttons || !event.currentTarget.contains(event.target as Node)) return
            const distance = event.currentTarget.getBoundingClientRect().right - event.clientX
            if (distance >= 0 && distance <= 8) {
              setAssistantRailOpen(true)
              setAssistantExpanded(true)
            }
          }}
          data-theme={resolvedTheme}
          data-window-mode={windowMode.mode}
          style={{
            /* 网格第一列与菜单栏共用同一宽度变量；窄窗口抽屉模式下置 0，浮层菜单不占轨。 */
            '--nav-width': rootWidth > 0 && rootWidth <= 900
              ? '0px'
              : (navMinimized ? '64px' : `${String(navWidth)}px`),
          } as CSSProperties}
        >
          {/* 全局顶栏：品牌、当前岗位指标与日期，横跨整窗。 */}
          <header className={`${css.topbar} ${windowMode.mode === 'chat' ? windowCss.chatHidden : ''}`} data-window-drag>
            <div className={`${css.brand} ${shell.brandBlock}`}>
              <OemBrandMark size={22} fallback={<IconLayersOutlineRegular size={20} />} />
              <div>
                <strong>{t('panel')}<span className={css.version}>({workbenchVersion})</span></strong>
                {!liveHome && <small>{t('tenant')}</small>}
              </div>
            </div>
            <HeaderMetricsContainer key={`${identity.user.userId ?? 'demo'}:${identity.fetchedAt ?? ''}`}
              live={liveHome} t={t} />
            <div className={shell.headerMeta}>
              <OpenConsoleButton t={t} className={shell.iconButton} />
              <button
                type="button"
                className={shell.aiToggle}
                aria-pressed={railVisible}
                aria-label={t('header.aiToggle')}
                title={t('header.aiToggle')}
                onClick={independentAssistant ? requestIndependentAssistant : toggleAssistantRail}
              >
                <IconSparkleRegular size={14} />
                <span>{t('header.ai')}</span>
              </button>
              <button
                type="button"
                className={shell.iconButton}
                aria-label={t('header.settings')}
                title={t('header.settings')}
                onClick={() => {
                  setSettingsOpen(true)
                  // 刚启动时会话可能尚未建立（或上次创建失败）：补建一次，
                  // 让设置里的「技能」页签有会话可挂载，目录随会话就绪自动刷新。
                  if (!independentAssistant && liveHome && assistantReference === undefined && !assistantLoading) startAssistantSession()
                }}
              >
                <IconSettingsOutlineRegular size={16} />
              </button>
              <button
                type="button"
                className={shell.syncPill}
                aria-label={t('header.syncHint')}
                title={t('header.syncHint')}
                onClick={() => { setIntegrationOpen(true) }}
              >
                <IconDatabaseOutlineRegular size={14} />
                <span>{t('header.sync')}</span>
                <b>{syncTime}</b>
              </button>
              <button
                type="button"
                className={shell.clockChip}
                title={t('header.openCalendar')}
                aria-label={t('header.openCalendar')}
                onClick={() => { openSystemCalendar() }}
              >
                <b>{clockTime}</b>
                <small>{clockDate}</small>
              </button>
              <span className={shell.headerDivider} aria-hidden="true" />
              <span className={shell.avatar} aria-hidden="true">
                {identity.user.displayName.charAt(0)}
              </span>
              <span className={shell.userChip}>
                <b>{identity.user.displayName}</b>
                <small>{t(`role.${role}`)}</small>
              </span>
              <Button
                className={css.menuToggle}
                aria-expanded={navOpen}
                aria-label={t('openNav')}
                onClick={() => { setNavOpen(!navOpen) }}
                icon={<IconPanelLeftOutlineRegular size={16} />}
              />
              <Button
                className={shell.railToggle}
                aria-label={t('header.assistantToggle')}
                aria-expanded={assistantExpanded}
                onClick={toggleAssistantRail}
                icon={<IconNewChatOutlineRegular size={16} />}
              />
            </div>
          </header>
          {windowMode.mode !== 'pet' && <aside
            className={`${css.navigation} ${windowMode.mode === 'chat' ? windowCss.chatHidden : ''} ${navOpen ? css.openNavigation : ''} ${navIconOnly && !navOpen ? css.iconNav : ''}`}
            aria-label={t('navLabel')}
          >
            {/* 左上方模块入口统一使用工作台导航。 */}
            <div className={`${shell.modules} ${navIconOnly ? shell.modulesIcon : ''}`}>
              {canSeeAiCenter && (
                <button
                  type="button"
                  className={`${shell.module} ${shell.moduleAi} ${view === 'dashboard' ? shell.moduleActive : ''}`}
                  aria-label={t('module.ai')}
                  title={t('module.ai')}
                  onClick={() => { selectView('dashboard') }}
                >
                  <span className={shell.moduleIcon}><IconAgentPresetOutlineRegular size={16} /></span>
                  {!navIconOnly && <span className={shell.moduleText}>
                    <strong>{t('module.ai')}</strong>
                  </span>}
                  {!navIconOnly && <span className={shell.moduleBadge}>{t('module.aiBadge')}</span>}
                </button>
              )}
              {/* AI 助理入口：BOT 智能体上线前的占位页，置于项目管理上方。 */}
              <button
                type="button"
                className={`${shell.module} ${view === 'ai-assistant' ? shell.moduleActive : ''}`}
                aria-label={t('module.aiAssistant')}
                title={t('module.aiAssistant')}
                onClick={() => { selectView('ai-assistant') }}
              >
                <span className={shell.moduleIcon}><IconSparkleRegular size={16} /></span>
                {!navIconOnly && <span className={shell.moduleText}>
                  <strong>{t('module.aiAssistant')}</strong>
                </span>}
              </button>
              <button
                type="button"
                className={`${shell.module} ${shell.moduleProjects} ${view === 'project-operations' ? shell.moduleActive : ''}`}
                aria-label={t('module.projects')}
                title={t('module.projects')}
                onClick={() => { selectView('project-operations') }}
              >
                <span className={shell.moduleIcon}><IconProjectAddOutlineRegular size={16} /></span>
                {!navIconOnly && <span className={shell.moduleText}>
                  <strong>{t('module.projects')}</strong>
                </span>}
                {!navIconOnly && <span className={shell.moduleBadge}>
                  {t('module.projectsCount', { count: liveHome && liveProjectCount !== undefined ? liveProjectCount : projectRecords.length })}
                </span>}
              </button>
              <button
                type="button"
                className={`${shell.module} ${shell.moduleKnowledge} ${view === 'doclib' ? shell.moduleActive : ''}`}
                aria-label={t('module.knowledge')}
                title={t('module.knowledge')}
                onClick={onOpenDoclib}
                disabled={onOpenDoclib === undefined}
              >
                <span className={shell.moduleIcon}><IconLightOutlineRegular size={16} /></span>
                {!navIconOnly && <span className={shell.moduleText}>
                  <strong>{t('module.knowledge')}</strong>
                </span>}
              </button>
              <button type="button" className={`${shell.module} ${view === 'personal-pages' ? shell.moduleActive : ''}`}
                aria-label={t('personalPages.nav')}
                title={t('personalPages.nav')}
                aria-current={view === 'personal-pages' ? 'page' : undefined} onClick={() => { selectView('personal-pages') }}>
                <span className={shell.moduleIcon}><IconLayersOutlineRegular size={16} /></span>
                {!navIconOnly && <span className={shell.moduleText}><strong>{t('personalPages.nav')}</strong></span>}
              </button>
            </div>
            {!liveHome && !navIconOnly && <label className={css.roleSelect}>
              {t('role')}
              <select
                aria-label={t('role')}
                value={role}
                onChange={(e) => {
                  const id = roleIds.find(id => id === e.target.value)
                  if (id) {
                    selectPosition(id)
                  }
                }}
              >
                {roleGroups.map(group => (
                  <optgroup key={group.label} label={t(group.label)}>
                    {group.roles.map(id => (
                      <option key={id} value={id}>
                        {t(`role.${id}`)}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>}
            {!liveHome && !navIconOnly && <small className={css.positionCount}>{t('roleCount')}</small>}
            <nav>
              {menuSections.map(section => (
                <div key={section.id}>
                  {!navIconOnly && <p className={css.groupLabel}>{t(section.label)}</p>}
                  {section.entries.map((n) => {
                    const Icon = navIcons[n.id] ?? IconLayersOutlineRegular
                    const parentActive = view === n.id || n.children?.some(child => child.id === view) === true
                    return (
                      <div key={n.id}>
                        <button
                          className={parentActive || (view === 'team' && n.id === 'groups') ? css.activeNav : ''}
                          onClick={() => {
                            selectView(n.id)
                            if (n.children !== undefined) {
                              setExpandedMenus((previous) => {
                                const next = new Set(previous)
                                if (next.has(n.id)) next.delete(n.id)
                                else next.add(n.id)
                                return next
                              })
                            }
                          }}
                          aria-label={t(n.label)}
                          title={t(n.label)}
                          aria-current={parentActive || (view === 'team' && n.id === 'groups') ? 'page' : undefined}
                          aria-expanded={n.children === undefined ? undefined : expandedMenus.has(n.id)}
                        >
                          <Icon size={17} />
                          <span>{t(n.label)}</span>
                          {view !== 'tasks' && !liveHome && n.id === 'assistant' && unread > 0 && <b>{unread}</b>}
                        </button>
                        {n.children !== undefined && expandedMenus.has(n.id) && (
                          <div className={css.submenu} aria-label={t(n.label)}>
                            {n.children.map((child) => {
                              const ChildIcon = navIcons[child.id] ?? IconLayersOutlineRegular
                              return <button
                                key={child.id}
                                className={view === child.id ? css.submenuActive : ''}
                                onClick={() => { selectView(child.id) }}
                                aria-current={view === child.id ? 'page' : undefined}
                              >
                                <ChildIcon size={15} />
                                <span>{t(child.label)}</span>
                              </button>
                            })}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              ))}
            </nav>
            {/* 底部两键：左侧最小化菜单（仅图标），右侧返回本地工作台（图标模式下隐藏）。 */}
            <div className={css.return}>
              <Button
                size="sm"
                icon={<IconPanelLeftOutlineRegular size={15} />}
                aria-pressed={navMinimized}
                onClick={() => { setNavMinimized(!navMinimized) }}
                title={t('navMinimize')}
                aria-label={t('navMinimize')}
              />
              {!navIconOnly && <Button
                size="sm"
                icon={<IconChevronLeftOutlineRegular size={15} />}
                onClick={onReturn}
                title={t('returnLocal')}
                aria-label={t('returnLocal')}
              >
                {t('returnLocal')}
              </Button>}
            </div>
          </aside>}
          <div className={`${css.main} ${windowMode.mode === 'chat' ? windowCss.chatHidden : ''}`}>
            {/* 菜单栏与内容页之间的拖拽分隔条：可把菜单拖窄到图标模式或拖宽挤占内容页。 */}
            <div
              className={css.navResizer}
              role="separator"
              aria-orientation="vertical"
              aria-label={t('rail.resize')}
              onPointerDown={beginNavResize}
            />
            <div ref={contentRef} data-workbench-content className={`${css.content} ${contentHidden ? css.contentHidden : ''}`}>
              {/* 各页不再渲染顶部大标题，内容直接从顶部开始。 */}
              {view === 'personal-pages' ? <PersonalPages t={t} /> : view === 'doclib' ? (
                <button type="button" onClick={onOpenDoclib} disabled={onOpenDoclib === undefined}>
                  打开独立资料中心
                </button>
              ) : isOperatorView(view) ? (
                <OperatorWorkbench
                  t={t}
                  screen={screenOfView(view)}
                  onNavigate={(screen) => { selectView(viewOfScreen(screen)) }}
                />
              ) : view === 'profile' ? (
                <ProfileContainer model={identity} t={t} />
              ) : view === 'customer-resources' ? (
                <CustomerResourcesScreen t={t} />
              ) : view === 'material-center' ? (
                <MaterialCenter key={`${identity.user.userId ?? 'unknown'}:${identity.fetchedAt ?? ''}`} t={t} />
              ) : view === 'quality-center' ? (
                <QualityCenter key={`${identity.user.userId ?? 'unknown'}:${identity.fetchedAt ?? ''}`} t={t} />
              ) : view === 'finance-center' ? (
                <FinanceCenter key={`${identity.user.userId ?? 'unknown'}:${identity.fetchedAt ?? ''}`} t={t} />
              ) : view === 'human-center' ? (
                <HumanCenter key={`${identity.user.userId ?? 'unknown'}:${identity.fetchedAt ?? ''}`} />
              ) : view === 'equipment-ledger' ? (
                <EquipmentLedgerScreen t={t} />
              ) : view === 'work-hours' ? (
                <WorkHoursScreen t={t} initial={laborLink} userId={identity.user.userId} />
              ) : view === 'weekly-daily-reports' ? (
                <button onClick={() => props.onOpenBusinessPanel?.('weekly-daily-reports')}>打开工作记录</button>
              ) : view === 'meeting-rooms' ? (
                <MeetingRoomsScreen t={t} />
              ) : view === 'organization' ? (
                <OrganizationScreen t={t} />
              ) : view === 'tasks' ? (
                <>
                  <TodosCard />
                  {liveHome && <PersonalWorkspace key={view} t={t} section={view} />}
                  <ReportTasks t={t} />
                </>
              ) : view === 'position-operations' ? (
                <PlatformHome key={view} t={t} section={view} onAnalyze={openRoleConversation}
                  onTemplateDraft={prepareTemplateDraft} navigation={navigation} />
              ) : view === 'business-analysis' ? (
                <BusinessAnalysisScreen t={t} />
              ) : liveHome ? (
                view === 'assistant' ? (
                  <>
                    <PlatformHome key={view} t={t} section={view} onAnalyze={openRoleConversation}
                      onTemplateDraft={prepareTemplateDraft} navigation={navigation} />
                    <NotificationsScreen t={t} />
                  </>
                ) : view === 'dashboard' ? (
                  <DashboardScreen t={t} />
                ) : ['priorities', 'methods', 'project-operations'].includes(view)
                  ? (
                    <>
                      <PlatformHome key={view} t={t} section={view} onAnalyze={openRoleConversation}
                        onTemplateDraft={prepareTemplateDraft} navigation={navigation} />
                    </>
                  )
                  : view === 'work-methods' ? (
                    <button onClick={() => props.onOpenBusinessPanel?.('work-methods')}>打开资料中心工作方法</button>
                  ) : view === 'calendar'
                    ? <button onClick={() => props.onOpenBusinessPanel?.('calendar')}>打开工程日历</button>
                    : view === 'files'
                      ? <FilesScreen t={t} />
                      // 线上模式的工作群与 AI 助理均展示占位页，不走无数据源兜底。
                      : view === 'team' || view === 'groups'
                        ? <GroupsScreen t={t} />
                        : view === 'ai-assistant'
                          ? <AiAssistantScreen t={t} />
                          : <section className={css.card}><h1>{title}</h1><p>{t('live.unavailable')}</p></section>
              ) : view === 'assistant' ? (
                <>
                  <WorkHomeScreen t={t} />
                  <NotificationsScreen t={t} />
                </>
              ) : view === 'dashboard' ? (
                <DashboardScreen t={t} />
              ) : view === 'project-operations' ? (
                <><ProjectSop t={t} /><ProjectOpsScreen t={t} /></>
              ) : view === 'priorities' ? (
                <PrioritiesScreen t={t} />
              ) : view === 'work-methods' ? (
                <button onClick={() => props.onOpenBusinessPanel?.('work-methods')}>打开资料中心工作方法</button>
              ) : view === 'agent' ? (
                <AgentScreen t={t} />
              ) : view === 'versions' ? (
                <VersionsScreen t={t} />
              ) : view === 'calendar' ? (
                <button onClick={() => props.onOpenBusinessPanel?.('calendar')}>打开工程日历</button>
              ) : view === 'team' || view === 'groups' ? (
                <GroupsScreen t={t} />
              ) : view === 'ai-assistant' ? (
                <AiAssistantScreen t={t} />
              ) : view === 'work' ? (
                <TaskWorkScreen t={t} />
              ) : view === 'files' ? (
                <FilesScreen t={t} />
              ) : (
                <>
                  <p className={css.intro}>{t('methods.intro')}</p>
                  <MethodCards />
                  <p className={css.intro}>{t('guide.prototype')}</p>
                </>
              )}
              {feedback && (
                <p role="status" className={css.feedback}>
                  {feedback}
                </p>
              )}
              {!liveHome && view !== 'position-operations' && <p className={css.disclaimer}>{t('demoNote')}</p>}
            </div>
          </div>
          {/* 右侧常驻智能问答栏：宽屏一直显示，窄屏由顶栏开关以抽屉形式唤出。 */}
          {!independentAssistant && <aside
            className={`${shell.assistantRail} ${windowMode.mode === 'chat' ? windowCss.chatRail : ''} ${assistantRailOpen ? '' : shell.railCollapsed} ${assistantExpanded ? shell.railExpanded : ''} ${assistantFull ? shell.railFullscreen : ''}`}
            onMouseEnter={() => { pointerInAssistant.current = true }}
            onMouseLeave={(event) => {
              pointerInAssistant.current = false
              if (autoHideAssistant && !event.currentTarget.contains(document.activeElement)) closeAssistantRail()
            }}
            onBlur={(event) => {
              const focusInside = event.currentTarget.contains(event.relatedTarget)
              if (autoHideAssistant && !pointerInAssistant.current && !focusInside) closeAssistantRail()
            }}
            data-placement={placement}
            aria-label={t('conversation.railTitle')}
            style={assistantFull ? undefined : { width: assistantWidth, ...floatingAssistant.style }}
          >
            {assistantFull || placement === 'floating' ? null : (
              <div
                className={`${shell.railResizer} ${windowMode.mode === 'chat' ? windowCss.chatHidden : ''}`}
                role="separator"
                aria-orientation="vertical"
                aria-label={t('rail.resize')}
                onPointerDown={beginRailResize}
              />
            )}
            {placement === 'floating' && !assistantFull && windowMode.mode === 'workbench' && <FloatingAssistantHandles
              onResize={floatingAssistant.resize} onKeyboardResize={floatingAssistant.keyboardResize} />}
            <div className={`${shell.railHeader} ${windowMode.mode === 'chat' ? windowCss.chatHeader : ''}`}
              onPointerDown={floatingAssistant.drag}>
              {windowMode.mode === 'chat' && <div className={windowCss.windowModeActions}>
                <span data-window-drag>岗位工作台</span>
                <button type="button" onClick={() => { void switchWindowMode('pet') }}>
                  <span className={windowCss.windowModeIcon} style={{ maskImage: `url("${petModeIcon}")` }} aria-hidden="true" />
                  桌宠
                </button>
                <button type="button" onClick={() => { void switchWindowMode('workbench') }}>
                  <IconLayersOutlineRegular size={16} />完整工作台
                </button>
              </div>}
              <div className={`${shell.railTabs} ${windowMode.mode === 'chat' ? windowCss.chatHidden : ''}`}>
                <button
                  type="button"
                  className={assistantTab === 'chat' ? shell.railTabActive : shell.railTab}
                  onClick={() => { setAssistantTab('chat') }}
                >{t('conversation.railTitle')}</button>
                <button
                  type="button"
                  className={assistantTab === 'risk' ? shell.railTabActive : shell.railTab}
                  onClick={() => { setAssistantTab('risk') }}
                >{t('rail.risk')}</button>
                <button
                  type="button"
                  className={assistantTab === 'advice' ? shell.railTabActive : shell.railTab}
                  onClick={() => { setAssistantTab('advice') }}
                >{t('rail.advice')}</button>
              </div>
              <button
                type="button"
                className={`${shell.railClose} ${windowMode.mode === 'chat' ? windowCss.chatHidden : ''}`}
                aria-label={assistantFull ? t('rail.restore') : t('rail.expand')}
                aria-pressed={assistantFull}
                onClick={() => { setAssistantFull(!assistantFull) }}
              >
                {assistantFull ? <IconCompactOutlineRegular size={14} /> : <IconFullscreenOutlineRegular size={14} />}
              </button>
              <button
                type="button"
                className={`${shell.railClose} ${windowMode.mode === 'chat' ? windowCss.chatHidden : ''}`}
                aria-label={t('conversation.collapse')}
                onClick={closeAssistantRail}
              >×</button>
            </div>
            {assistantTab === 'risk' ? (
              <div className={shell.railBody}>
                <p className={shell.railSectionHint}>{t('rail.riskHint')}</p>
                {projectRisks.map(risk => (
                  <div key={risk.id} className={shell.railListItem}>
                    <strong>{t(risk.title)}</strong>
                    <small>{t(`role.${risk.owner}`)} · {t('rail.due', { due: risk.due })}</small>
                    <span className={shell.riskLevel}>
                      {t(`rail.probability.${risk.probability}`)} · {t(`rail.impact.${risk.impact}`)}
                    </span>
                  </div>
                ))}
              </div>
            ) : assistantTab === 'advice' ? (
              <div className={shell.railBody}>
                <p className={shell.railSectionHint}>{t('rail.adviceHint')}</p>
                {projectActions.map(action => (
                  <div key={action.id} className={shell.railListItem}>
                    <strong>{t(action.title)}</strong>
                    <small>{t(`role.${action.owner}`)} · {action.due}</small>
                  </div>
                ))}
              </div>
            ) : assistantLoading ? (
              <p className={shell.railState}>{t('conversation.loading')}</p>
            ) : assistantError ? (
              <div className={shell.railState}>
                <p>{t('conversation.error')}</p>
                <Button variant="outline" onClick={() => { openRoleConversation() }}>{t('conversation.retry')}</Button>
              </div>
            ) : assistantReference !== undefined ? (
              <div className={shell.railSession}>
                {voiceNotice && <p role="status" className={shell.railState}>{voiceNotice}</p>}
                <AssistantWorkspaceProvider control={
                  <RailWorkspaceTree t={t} workspaces={workspaceSnapshot} currentSessionId={assistantReference.sessionId}
                    createSession={workspaceId => createWorkspaceSession(workspaceId).then(() => undefined)}
                    openSession={sessionId => openSession(sessionId).then((reference) => {
                      setAssistantReference(reference)
                      setAssistantError(false)
                      setAssistantLoading(false)
                    })}
                    renderFactorySlot={renderFactorySlot} />
                }>
                  <SessionProvider session={assistantReference}>
                    {renderSlot('yuanshu.assistant.conversation', {})}
                  </SessionProvider>
                </AssistantWorkspaceProvider>
              </div>
            ) : null}
          </aside>}
          <WorkbenchModal
            open={dialog !== null}
            className={`${css.detailDialog}`}
            contentClassName={`${css.detailContent}`}
            footer={dialog === 'submit' ? (
              <Button variant="primary" onClick={() => {
                actions.submitDraft(key, initial)
                if (currentWorkItem !== undefined) actions.setWorkStatus(currentWorkItem.id, 'review')
                setDialog(null)
                setWorkStage(3)
                setFeedback(t('work.submitted'))
              }}>{t('confirm')}</Button>
            ) : undefined}
            onClose={() => {
              setDialog(null)
            }}
            closeLabel={t('close')}
            title={dialog === 'source' ? t(`${role}.source${sourceIndex}` as WorkbenchKey) : t(
              dialog === 'group'
                ? 'groups.createTitle'
                : dialog === 'event'
                  ? 'calendar.add'
                  : dialog === 'compare'
                    ? 'versions.compare'
                    : 'work.submit',
            )}
          >
            {dialog === 'group' ? (
              <form className={css.createGroupForm} onSubmit={(event) => { event.preventDefault(); createGroup() }}>
                <label>
                  {t('groups.name')}
                  <Input
                    required
                    data-modal-autofocus
                    value={newGroupName}
                    onChange={(event) => { setNewGroupName(event.target.value) }}
                  />
                </label>
                <label>
                  {t('groups.kindLabel')}
                  <select value={newGroupKind} onChange={(event) => { setNewGroupKind(event.target.value as WorkgroupKind) }}>
                    {(['project', 'supervision', 'topic'] as const).map(kind => (
                      <option value={kind} key={kind}>{t(`groups.kind.${kind}`)}</option>
                    ))}
                  </select>
                </label>
                <fieldset>
                  <legend>{t('groups.members')}</legend>
                  <div className={css.groupMemberTags}>
                    {newGroupMembers.map(member => (
                      <span className={css.groupMember} key={member}>
                        <strong>{t(`role.${member}`)}</strong>
                        <Button type="button" size="sm" variant="ghost" aria-label={t('groups.removeMember', { role: t(`role.${member}`) })} onClick={() => {
                          setNewGroupMembers(members => members.filter(id => id !== member))
                        }}>×</Button>
                      </span>
                    ))}
                    {newGroupMembers.length === 0 && <small>{t('groups.noMembers')}</small>}
                  </div>
                  <div className={css.groupInvite}>
                    <label>
                      {t('groups.invitePosition')}
                      <select
                        aria-label={t('groups.invitePosition')}
                        value={selectedNewGroupInviteRole ?? ''}
                        onChange={(event) => { setNewGroupInviteRole(event.target.value as RoleId) }}
                        disabled={newGroupInviteChoices.length === 0}
                      >
                        {newGroupInviteChoices.map(id => <option value={id} key={id}>{t(`role.${id}`)}</option>)}
                      </select>
                    </label>
                    <Button type="button" variant="outline" disabled={selectedNewGroupInviteRole === undefined} onClick={() => {
                      if (selectedNewGroupInviteRole !== undefined) setNewGroupMembers(members => [...members, selectedNewGroupInviteRole])
                    }}>{t('groups.addMember')}</Button>
                  </div>
                </fieldset>
                <Button type="submit" variant="primary" disabled={!newGroupName.trim() || newGroupMembers.length === 0}>{t('groups.create')}</Button>
              </form>
            ) : dialog === 'submit' ? (
              <>
                <p>{t('work.reviewNote')}</p>
                <h3>{t('guide.reviewTitle')}</h3>
                <MethodChecks />
                <p className={css.intro}>
                  {currentTitle} · {t(`role.${role}`)}
                </p>
              </>
            ) : dialog === 'event' ? (
              <form
                className={css.eventForm}
                onSubmit={(e) => {
                  e.preventDefault()
                  if (eventTitle.trim()) {
                    actions.addEvent(eventTitle.trim())
                    setDialog(null)
                  }
                }}
              >
                <label>
                  {t('calendar.title')}
                  <Input
                    required
                    data-modal-autofocus
                    value={eventTitle}
                    onChange={(e) => {
                      setEventTitle(e.target.value)
                    }}
                  />
                </label>
                <Button variant="primary" type="submit" disabled={!eventTitle.trim()}>
                  {t('calendar.add')}
                </Button>
              </form>
            ) : dialog === 'compare' ? (
              <div className={css.compare}>
                <section>
                  <h3>{t('versions.before')}</h3>
                  <p>{versions[selectedVersion - 1]?.text ?? t('versions.noPrevious')}</p>
                  <ExecutionSnapshot version={versions[selectedVersion - 1]} />
                </section>
                <section>
                  <h3>{t('versions.after')}</h3>
                  <p>{versions[selectedVersion]?.text}</p>
                  <ExecutionSnapshot version={versions[selectedVersion]} />
                </section>
              </div>
            ) : (
              <p>{t('files.intro')}</p>
            )}
          </WorkbenchModal>
          <IntegrationStatusDialog
            open={integrationOpen}
            onClose={() => { setIntegrationOpen(false) }}
            t={t}
            snapshot={integration}
            syncing={syncing} testing={integrationTesting}
            failed={integrationFailed}
            onTest={runIntegrationTest}
            onDetails={(target) => { setIntegrationOpen(false); setIntegrationDetails(target) }}
          />
          <IntegrationCatalogDialog target={integrationDetails}
            onClose={() => { setIntegrationDetails(null); setIntegrationOpen(true) }} t={t} />
          {windowMode.mode === 'workbench' && <FloatingFeedback t={t} pageTitle={title} pagePath={`/yuanshu-workbench/${view}`} />}
          {windowMode.mode === 'workbench' && !assistantFull && <DesktopPet preferences={desktopPet.preferences}
            reminder={desktopPetTodos.reminder}
            openCount={desktopPetTodos.openCount}
            onPosition={(coordinates) => { desktopPet.update({ ...desktopPet.preferences, coordinates }) }}
            rightOffset={railVisible ? dockedWidth : 0}
            onMode={(mode) => {
              if (mode === 'workbench') { desktopPet.update({ ...desktopPet.preferences, enabled: false }); return }
              void switchWindowMode(mode)
            }}
            onTasks={() => { selectView('tasks') }}
            onVoice={(action) => {
              queuePetVoice(action)
              void switchWindowMode('pet').catch(() => { clearPetVoice() })
            }} />}
          <SettingsDialog
            menuPermissions={menuPermissions}
            assistant={{ ...assistant, update: personalConfig.assistant }}
            desktopPet={desktopPet}
            personalConfig={personalConfig}
            open={settingsOpen}
            onClose={() => { setSettingsOpen(false) }}
            t={t}
            theme={theme}
            resolvedTheme={resolvedTheme}
            onTheme={personalConfig.theme}
            textSize={textSize}
            onTextSize={personalConfig.textSize}
            source={personalConfig.settings}
            sessionId={assistantReference?.sessionId}
          />
        </div>
      </WorkbenchPageContext.Provider>
    </div>
  )
  const petPortal = windowMode.mode === 'pet' ? createPortal(
    <DesktopPetWindow preferences={desktopPet.preferences} reminder={desktopPetTodos.reminder}
      openCount={desktopPetTodos.openCount}
      appearanceClass={appearanceClasses} error={petWindowError}
      voiceWorkspaceTitle={workspaceSnapshot.items.find(item => assistantReference !== undefined
        && item.sessionIds.includes(assistantReference.sessionId))?.title}
      voicePanel={petVoiceOpen && assistantReference !== undefined ? <div className={windowCss.petVoiceConversation}>
        {voiceNotice && <p role="status">{voiceNotice}</p>}
        <SessionProvider session={assistantReference}>
          {renderSlot('yuanshu.assistant.conversation', {})}
        </SessionProvider>
      </div> : undefined}
      onCloseVoice={() => {
        setPetVoicePending(null)
        setPetVoiceOpen(false)
        setVoiceNotice('')
        void expandPetWindow(false).catch((error: unknown) => {
          setPetWindowError(error instanceof Error ? error.message : '无法收起语音面板')
        })
      }}
      onVoice={(action) => {
        if (workspaceSnapshot.phase === 'pending' && workspaceSnapshot.state !== 'error') {
          queuePetVoice(action)
          setPetWindowError('正在读取工作区，请稍候…')
        } else startPetVoice(action)
      }}
      onMode={(mode) => {
        clearPetVoice()
        setPetWindowError('')
        if (mode === 'workbench') desktopPet.update({ ...desktopPet.preferences, enabled: false })
        void switchWindowMode(mode).catch((error: unknown) => {
          setPetWindowError(error instanceof Error ? error.message : '无法切换窗口')
        })
      }}
      onTasks={() => {
        clearPetVoice()
        setPetWindowError('')
        queuePetTasks()
        void switchWindowMode('workbench').catch((error: unknown) => {
          clearPetTasks()
          setPetWindowError(error instanceof Error ? error.message : '无法打开我的任务')
        })
      }} />,
    document.body) : null
  return <WorkbenchAppearanceContext.Provider value={appearanceClasses}>
    {windowMode.mode === 'pet' ? petPortal : panel}
  </WorkbenchAppearanceContext.Provider>
}
