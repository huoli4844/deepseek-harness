/** CSS Modules 类型由宿主编译器提供。 */
declare module '*.module.css' { const classes: Readonly<Record<string, string>>; export default classes }
