// Pin the root: there is a stray package-lock.json in the home directory above this project.
const config = { turbopack: { root: import.meta.dirname } };
export default config;
