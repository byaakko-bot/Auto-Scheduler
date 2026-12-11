/**
 * `server-only` is a Next.js build-time guard: importing it in a module that
 * the client bundle pulls in is a build error. It has no runtime behaviour, and
 * outside Next's bundler there is nothing to resolve, so vitest is pointed here
 * instead. Without it, any test of a server module can only import its types.
 */
export {};
