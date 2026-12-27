import { Fragment, jsx, jsxs } from './jsx-runtime'

export { Fragment }
export const jsxDEV = (type, props, key, isStatic) => (isStatic ? jsxs : jsx)(type, props, key)
