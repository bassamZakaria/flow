import { ClsModuleOptions } from 'nestjs-cls';

export const clsConfig: ClsModuleOptions = {
  global: true,
  middleware: {
    mount: true,
    generateId: true,
    idGenerator: () => {
      return `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    },
    setup: (cls, req) => {
      cls.set('correlationId', cls.getId());
      cls.set('path', (req as { url?: string }).url);
    },
  },
};
