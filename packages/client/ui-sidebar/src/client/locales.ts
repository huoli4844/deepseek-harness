/** `sidebar` namespace dictionaries for shell controls and global panels. */

/** Simplified Chinese dictionary (the key-set source of truth). */
export const zh = {
  'panels.unpinTooltip': '从左侧栏取消固定',
  'panels.unpin': '从侧边栏取消固定{name}',
  'session.new': '新会话',
  'session.new.label': '新建会话',
  'toggle.open': '打开侧边栏',
  'toggle.collapse': '收起侧边栏',
  'panels.label': '全局面板',
  'navigation.label': '导航',
  'panels.more': '更多',
  'version.copied': '版本号复制成功',
  'panels.settings.title': '左侧插件列表',
  'panels.settings.description': '拖动调整插件在侧边栏的顺序；关闭开关后从侧边栏隐藏，仍可在「更多」菜单中打开。',
  'panels.settings.toggle': '在侧边栏显示{name}',
} satisfies Record<string, string>

/** The sidebar namespace key union. */
export type SidebarKey = keyof typeof zh

/** English dictionary, checked complete against the zh key set. */
export const en = {
  'panels.unpinTooltip': 'Unpin from left sidebar',
  'panels.unpin': 'Unpin {name} from sidebar',
  'session.new': 'New Session',
  'session.new.label': 'New session',
  'toggle.open': 'Open sidebar',
  'toggle.collapse': 'Collapse sidebar',
  'panels.label': 'Global panels',
  'navigation.label': 'Navigation',
  'panels.more': 'More',
  'version.copied': 'Version copied',
  'panels.settings.title': 'Sidebar panel list',
  'panels.settings.description': 'Drag to reorder panels in the sidebar; turning a switch off hides the panel from the sidebar while it stays available in the More menu.',
  'panels.settings.toggle': 'Show {name} in the sidebar',
} satisfies Record<SidebarKey, string>

/** Japanese copy, checked against the English keys. */
export const ja = {
  'panels.unpinTooltip': '左サイドバーから固定解除',
  'panels.unpin': '{name}をサイドバーから固定解除',
  'session.new': '新規セッション',
  'session.new.label': '新規セッション',
  'toggle.open': 'サイドバーを開く',
  'toggle.collapse': 'サイドバーを折りたたむ',
  'panels.label': 'グローバルパネル',
  'navigation.label': 'ナビゲーション',
  'panels.more': 'その他',
  'version.copied': 'バージョンをコピーしました',
  'panels.settings.title': 'サイドバーのパネル一覧',
  'panels.settings.description': 'ドラッグでサイドバー内の表示順を変更できます。スイッチをオフにするとサイドバーから隠れますが、「その他」メニューから開けます。',
  'panels.settings.toggle': '{name}をサイドバーに表示',
} satisfies Record<keyof typeof en, string>

/** Spanish dictionary, checked against the English keys. */
export const es = {
  'panels.unpinTooltip': 'Desanclar de la barra lateral izquierda',
  'panels.unpin': 'Desfijar {name} de la barra lateral',
  'session.new': 'Nueva sesión',
  'session.new.label': 'Nueva sesión',
  'toggle.open': 'Abrir barra lateral',
  'toggle.collapse': 'Contraer barra lateral',
  'panels.label': 'Paneles globales',
  'navigation.label': 'Navegación',
  'panels.more': 'Más',
  'version.copied': 'Versión copiada',
  'panels.settings.title': 'Lista de paneles de la barra lateral',
  'panels.settings.description': 'Arrastra para reordenar los paneles de la barra lateral; al apagar un interruptor el panel se oculta de la barra lateral y sigue disponible en el menú «Más».',
  'panels.settings.toggle': 'Mostrar {name} en la barra lateral',
} satisfies Record<keyof typeof en, string>

/** French dictionary, checked against the English keys. */
export const fr = {
  'panels.unpinTooltip': "Retirer l'épingle de la barre latérale gauche",
  'panels.unpin': 'Désépingler {name} de la barre latérale',
  'session.new': 'Nouvelle séance',
  'session.new.label': 'Nouvelle séance',
  'toggle.open': 'Ouvrir la barre latérale',
  'toggle.collapse': 'Réduire la barre latérale',
  'panels.label': 'Panneaux globaux',
  'navigation.label': 'Navigation',
  'panels.more': 'Plus',
  'version.copied': 'Version copiée',
  'panels.settings.title': 'Liste des panneaux de la barre latérale',
  'panels.settings.description': 'Faites glisser pour réordonner les panneaux de la barre latérale ; désactiver un interrupteur masque le panneau de la barre latérale, il reste accessible dans le menu « Plus ».',
  'panels.settings.toggle': 'Afficher {name} dans la barre latérale',
} satisfies Record<keyof typeof en, string>

/** German dictionary, checked against the English keys. */
export const de = {
  'panels.unpinTooltip': 'Von der linken Seitenleiste lösen',
  'panels.unpin': '{name} von der Seitenleiste lösen',
  'session.new': 'Neue Sitzung',
  'session.new.label': 'Neue Sitzung',
  'toggle.open': 'Seitenleiste öffnen',
  'toggle.collapse': 'Seitenleiste einklappen',
  'panels.label': 'Globale Bereiche',
  'navigation.label': 'Navigation',
  'panels.more': 'Mehr',
  'version.copied': 'Version kopiert',
  'panels.settings.title': 'Paneliste der Seitenleiste',
  'panels.settings.description': 'Ziehen Sie, um die Reihenfolge der Bereiche in der Seitenleiste zu ändern; ein ausgeschalteter Schalter blendet den Bereich aus der Seitenleiste aus, er bleibt über das Menü „Mehr" erreichbar.',
  'panels.settings.toggle': '{name} in der Seitenleiste anzeigen',
} satisfies Record<keyof typeof en, string>

/** Russian dictionary, checked against the English keys. */
export const ru = {
  'panels.unpinTooltip': 'Открепить от левой боковой панели',
  'panels.unpin': 'Открепить от боковой панели: {name}',
  'session.new': 'Новая сессия',
  'session.new.label': 'Новая сессия',
  'toggle.open': 'Открыть боковую панель',
  'toggle.collapse': 'Свернуть боковую панель',
  'panels.label': 'Глобальные панели',
  'navigation.label': 'Навигация',
  'panels.more': 'Ещё',
  'version.copied': 'Версия скопирована',
  'panels.settings.title': 'Список панелей боковой панели',
  'panels.settings.description': 'Перетащите, чтобы изменить порядок панелей на боковой панели; выключенный переключатель скрывает панель с боковой панели, она остаётся доступной в меню «Ещё».',
  'panels.settings.toggle': 'Показывать {name} на боковой панели',
} satisfies Record<keyof typeof en, string>

/** Portuguese dictionary, checked against the English keys. */
export const pt = {
  'panels.unpinTooltip': 'Soltar da barra lateral esquerda',
  'panels.unpin': 'Desafixar {name} da barra lateral',
  'session.new': 'Nova sessão',
  'session.new.label': 'Nova sessão',
  'toggle.open': 'Abrir barra lateral',
  'toggle.collapse': 'Recolher barra lateral',
  'panels.label': 'Painéis globais',
  'navigation.label': 'Navegação',
  'panels.more': 'Mais',
  'version.copied': 'Versão copiada',
  'panels.settings.title': 'Lista de painéis da barra lateral',
  'panels.settings.description': 'Arraste para reordenar os painéis da barra lateral; desligar um interruptor oculta o painel da barra lateral, ele continua disponível no menu «Mais».',
  'panels.settings.toggle': 'Mostrar {name} na barra lateral',
} satisfies Record<keyof typeof en, string>
