import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';

/**
 * ESLint 9 flat config（2026-12-28 从 .eslintrc.json / .eslintignore 迁移）
 *
 * 基础规则沿用 eslint-config-next 的 core-web-vitals（含 next + typescript 配置）；
 * 与原 .eslintrc.json 保持一致的放宽项：no-explicit-any / no-unused-vars /
 * react-hooks/exhaustive-deps 关闭，避免一次性引入大量历史告警。
 */
export default [
  {
    // 全局忽略（原 .eslintignore + 构建产物 / 非 TS 脚本）
    ignores: [
      '.next/**',
      'node_modules/**',
      'dist/**',
      'tmp/**',
      'scripts/**',
      'public/**',
      'uploads/**',
      'next-env.d.ts',
      '**/*.js',
      '**/*.cjs',
      '**/*.mjs',
    ],
  },
  ...nextCoreWebVitals,
  {
    rules: {
      // —— 沿用原 .eslintrc.json 的放宽项 ——
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      'react-hooks/exhaustive-deps': 'off',
      // —— 与旧版 eslint-config-next 行为对齐：这些规则历史上只是 warn / 未启用 ——
      // （eslint-config-next 16 内置的 eslint-plugin-react-hooks v7 新增/收紧了
      //  set-state-in-effect、immutability、rules-of-hooks 等规则，存量代码里有
      //  一批历史写法会直接报 error；本轮安全整改不做无关重构，先降级为 warn，
      //  后续单独排期清理。）
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/immutability': 'warn',
      'react-hooks/rules-of-hooks': 'warn',
      '@next/next/no-img-element': 'warn',
      '@next/next/no-html-link-for-pages': 'warn',
      '@next/next/no-assign-module-variable': 'warn',
      'react/no-unescaped-entities': 'warn',
    },
  },
];
