/**
 * release-it 自动化版本发布配置
 * 流程说明：
 * 1. 发布前自动执行 `pnpm test` 与 `pnpm build`，确保所有单元测试通过且产物构建无误。
 * 2. 自动更新 package.json 版本号、生成标准 Git 提交与 `v*` 标签并推送至远程仓库。
 * 3. 标签 `v*` 推送后将自动触发 `.github/workflows/deploy-pages.yml` 部署至 GitHub Pages，
 *    并同步创建 GitHub Release（配置 GITHUB_TOKEN 时自动发布，未配置时回退为网页发布）。
 */
import type { Config } from 'release-it'

const config: Config = {
  hooks: {
    'before:init': ['pnpm test', 'pnpm build'],
  },
  git: {
    commitMessage: 'chore: release v${version}',
    tagName: 'v${version}',
    tagAnnotation: 'Release v${version}',
    requireCleanWorkingDir: true,
    push: true,
  },
  npm: {
    // 纯前端静态站点项目不发布至 npm 仓库，仅同步更新 package.json 版本号
    publish: false,
  },
  github: {
    release: true,
    releaseName: 'Release v${version}',
    autoGenerate: true,
  },
}

export default config
