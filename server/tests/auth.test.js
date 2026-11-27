const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const env = require('../src/config/env');
const User = require('../src/modules/auth/user.model');
const RefreshToken = require('../src/modules/auth/refreshToken.model');

const API = '/api/v1/auth';
const creds = { name: 'Asha', email: 'asha@example.com', password: 'password123' };
const register = (body = creds) => request(app).post(`${API}/register`).send(body);
const login = () =>
  request(app).post(`${API}/login`).send({ email: creds.email, password: creds.password });
const cookieOf = (res) => res.headers['set-cookie'][0].split(';')[0];
const refresh = (cookie) => request(app).post(`${API}/refresh`).set('Cookie', cookie);

beforeAll(async () => {
  if (!env.MONGO_URI.includes('test')) throw new Error('Refusing to run tests on a non-test DB');
//   await mongoose.connect(env.MONGO_URI);
  await mongoose.connect(env.MONGO_URI, { serverSelectionTimeoutMS: 3000 });
  await User.init(); // make sure the unique email index exists
  await RefreshToken.init();
});
beforeEach(async () => {
  await User.deleteMany({});
  await RefreshToken.deleteMany({});
});
afterAll(() => mongoose.disconnect());

describe('register', () => {
  it('creates a user, never returns or stores the plain password', async () => {
    const res = await register();
    expect(res.status).toBe(201);
    expect(res.body.data.user.email).toBe('asha@example.com');
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
    const stored = await User.findOne({ email: creds.email });
    expect(stored.passwordHash).not.toBe(creds.password);
    expect(stored.passwordHash.startsWith('$2')).toBe(true);
  });

  it('rejects a duplicate email regardless of case (409)', async () => {
    await register();
    const res = await register({ ...creds, email: 'ASHA@example.com' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('rejects short passwords and unknown fields (400)', async () => {
    expect((await register({ ...creds, password: 'abc' })).status).toBe(400);
    expect((await register({ ...creds, role: 'owner' })).status).toBe(400);
  });
});

describe('login', () => {
  beforeEach(register);

  it('returns an access token and an httpOnly refresh cookie', async () => {
    const res = await login();
    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeDefined();
    expect(res.headers['set-cookie'][0]).toMatch(/HttpOnly/i);
  });

  it('gives the same 401 for a wrong password and an unknown email', async () => {
    const a = await request(app).post(`${API}/login`).send({ email: creds.email, password: 'wrongpass' });
    const b = await request(app).post(`${API}/login`).send({ email: 'nobody@example.com', password: 'wrongpass' });
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.body.error.message).toBe(b.body.error.message);
  });
});

describe('refresh and logout', () => {
  let firstCookie;
  beforeEach(async () => {
    await register();
    firstCookie = cookieOf(await login());
  });

  it('rotates the refresh token', async () => {
    const res = await refresh(firstCookie);
    expect(res.status).toBe(200);
    expect(cookieOf(res)).not.toBe(firstCookie);
  });

  it('detects reuse and revokes the whole session family', async () => {
    const rotated = cookieOf(await refresh(firstCookie));
    expect((await refresh(firstCookie)).status).toBe(401); // replayed old token
    expect((await refresh(rotated)).status).toBe(401);     // newest token is dead too
  });

  it('lets exactly one of two simultaneous refreshes succeed', async () => {
    const results = await Promise.all([refresh(firstCookie), refresh(firstCookie)]);
    const ok = results.filter((r) => r.status === 200);
    expect(ok).toHaveLength(1);
  });

  it('logout revokes the session (204, then refresh fails)', async () => {
    const out = await request(app).post(`${API}/logout`).set('Cookie', firstCookie);
    expect(out.status).toBe(204);
    expect((await refresh(firstCookie)).status).toBe(401);
  });
});

describe('GET /auth/me', () => {
  it('requires a valid access token', async () => {
    const user = (await register()).body.data.user;
    const { accessToken } = (await login()).body.data;

    expect((await request(app).get(`${API}/me`)).status).toBe(401);
    expect((await request(app).get(`${API}/me`).set('Authorization', 'Bearer garbage')).status).toBe(401);

    const ok = await request(app).get(`${API}/me`).set('Authorization', `Bearer ${accessToken}`);
    expect(ok.status).toBe(200);
    expect(ok.body.data.user.email).toBe(creds.email);

    const expired = jwt.sign(
      { sub: user.id, exp: Math.floor(Date.now() / 1000) - 10 },
      env.JWT_ACCESS_SECRET
    );
    const res = await request(app).get(`${API}/me`).set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_EXPIRED');
  });
});