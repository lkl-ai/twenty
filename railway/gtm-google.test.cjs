const test = require('node:test');
const assert = require('node:assert/strict');
const { gtmGoogleRedirect, patch } = require('./patch-gtm-google.cjs');
process.env.SERVER_URL = 'https://example.test/';
const workspaceId = '231180f7-e59d-4554-b593-8e5780185c34';
const state = '330180f7-e59d-4554-b593-8e5780185c34';
const returnToPath = '/gtm-login/' + state;
const user = { workspaceId, returnToPath, email: 'Member@example.test', action: 'join-workspace' };
const target = process.env.SERVER_URL + 'verify?loginToken=test&returnToPath=' + returnToPath;
const finish = 'https://gtm.lkl.ai/#google-login?state=' + state;
const res = { set() {}, redirect: url => url, status: status => ({end: () => status}) };
function login(overrides = {}, member = true, destination = target) {
  const auth = {
    userService: {
      findUserByEmailWithWorkspaces: async email => member && email === 'member@example.test'
        ? { userWorkspaces: [{workspaceId}] } : null,
    },
    signInUpWithSocialSSO: async () => destination,
  };
  return gtmGoogleRedirect({user: {...user, ...overrides}}, res, auth, 'google');
}

test('existing member receives the login token only at GTM', async () => {
  assert.equal(await login(), finish + '&loginToken=test');
});
test('no token for new accounts, other workspaces, invites or altered destinations', async () => {
  assert.equal(await login({}, false), finish);
  assert.equal(await login({workspaceId: 'other'}), finish);
  assert.equal(await login({workspaceInviteHash: 'test'}), finish);
  assert.equal(await login({returnToPath: '/gtm-login/invalid'}), 400);
  assert.equal(await login({}, true, target.replace('example.test','other.test')), finish);
  assert.equal(await login({}, true, target.replace('verify','error')), finish);
  assert.equal(await login({}, true, target.replace(state,'other')), finish);
});
test('preserves the stock callback and refuses unknown builds', async () => {
  const source = 'class Controller { async googleAuthRedirect(req, res) { return res.redirect(await this.authService.signInUpWithSocialSSO(req.user, providers.Google)); } }';
  const Controller = new Function('providers', patch(source) + ';return Controller')({Google: 'google'});
  const instance = new Controller();
  instance.authService = {signInUpWithSocialSSO: async () => 'stock'};
  assert.equal(await instance.googleAuthRedirect({user: {}},res), 'stock');
  assert.throws(() => patch(''));
  assert.throws(() => patch(patch(source)));
});
