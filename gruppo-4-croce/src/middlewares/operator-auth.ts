import type { Core } from '@strapi/strapi';
import { verifyOperatorToken } from '../utils/operator-token';

const operatorAuth: Core.MiddlewareFactory = () => async (ctx, next) => {
  const match = /^Bearer\s+(.+)$/i.exec(ctx.get('authorization'));
  const token = match?.[1];
  const payload = token ? verifyOperatorToken(token, process.env.JWT_SECRET ?? '') : null;

  if (!payload) {
    ctx.unauthorized('Sessione non valida o scaduta');
    return;
  }

  ctx.state.operatorDocumentId = payload.sub;
  await next();
};

export default operatorAuth;