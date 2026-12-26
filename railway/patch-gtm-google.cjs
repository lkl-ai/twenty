const fs = require('node:fs');
const path = require('node:path');

// This function is embedded in the pinned server image. Keep it self-contained.
async function gtmGoogleRedirect(req, res, auth, google) {
  const match = /^\/gtm-login\/([a-f0-9-]{36})$/.exec(req.user.returnToPath);
  const workspace = '231180f7-e59d-4554-b593-8e5780185c34';
  res.set('Cache-Control', 'no-store');
  res.set('Referrer-Policy', 'no-referrer');
  if (!match) return res.status(400).end();
  const params = new URLSearchParams({ state: match[1] });
  const finish = () => res.redirect('https://gtm.lkl.ai/#google-login?' + params);
  if (req.user.workspaceId !== workspace || req.user.workspaceInviteHash ||
      req.user.action !== 'join-workspace' || req.user.billingCheckoutSessionState) {
    return finish();
  }

  try {
    // Passport has already checked the verified Google email. Only existing
    // members can proceed to Twenty's standard provider and access checks.
    const user = await auth.userService.findUserByEmailWithWorkspaces(req.user.email.toLowerCase());
    if (!user?.userWorkspaces.some((entry) => entry.workspaceId === workspace)) return finish();
    const target = new URL(await auth.signInUpWithSocialSSO(req.user, google));
    const token = target.searchParams.get('loginToken');
    if (target.origin === new URL(process.env.SERVER_URL).origin && target.pathname === '/verify' &&
        target.searchParams.get('returnToPath') === req.user.returnToPath && token) {
      params.set('loginToken', token);
    }
  } catch {
    // Never reflect provider errors, email addresses or the original URL.
    console.warn('GTM Google login could not complete');
  }
  return finish();
}

function patch(source) {
  const signature = /async googleAuthRedirect\(req,\s*res\)\s*\{/g;
  const provider = source.match(/signInUpWithSocialSSO\(\s*req\.user,\s*([\w$.]+\.Google)\s*,?\s*\)/);
  if (source.match(signature)?.length !== 1 || !provider || source.includes('gtmGoogleRedirect')) {
    throw new Error('Unexpected Google callback in Twenty image');
  }
  return source.replace(signature, (line) => line + `
    if (typeof req.user.returnToPath === 'string' && req.user.returnToPath.startsWith('/gtm-login/')) {
      return (${gtmGoogleRedirect.toString()})(req, res, this.authService, ${provider[1]});
    }
  `);
}

if (require.main === module) {
  const root = '/app/packages/twenty-server/dist';
  const files = fs.readdirSync(root, { recursive: true })
    .filter((file) => path.basename(file) === 'google-auth.controller.js');
  if (files.length !== 1) throw new Error('Expected one Google controller');
  const file = path.join(root, files[0]);
  const patched = patch(fs.readFileSync(file, 'utf8'));
  new (require('node:vm').Script)(patched);
  fs.writeFileSync(file, patched);
}
module.exports = { patch, gtmGoogleRedirect };
