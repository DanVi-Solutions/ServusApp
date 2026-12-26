const lintStagedConfig = {
  "*.{js,jsx,mjs,cjs}": [
    "eslint --fix --max-warnings 0 --no-warn-ignored",
    "prettier --write --ignore-path ../../.prettierignore",
  ],
  "*.{css,md}": "prettier --write --ignore-path ../../.prettierignore",
};

export default lintStagedConfig;
