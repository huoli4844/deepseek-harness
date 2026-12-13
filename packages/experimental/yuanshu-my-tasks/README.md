# 元枢待办事项插件

该插件将少仕租户的当前账号待办及处理状态从岗位工作台迁移为 Harness 一级面板。航宇智造使用独立的 `@deepseek-ai/dsh-yuanshu-hangyu-tasks` 插件、路由、工具和待办文件；两个插件不读取或修改彼此的待办。

本插件入口位于 `src/client/index.ts`，页面容器位于 `src/client/panel.tsx`。客户端经元枢基础服务的 `/yuanshu-workbench/todos` 访问少仕待办，工具为 `yuanshu_todo_*`，文件保存在 `yuanshu-workbench/todos.json`。航宇待办的端点和本地文件均独立。
