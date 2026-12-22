import http from "k6/http";
import { check } from "k6";

// k6 envs
const BASE_URL = __ENV.BASE_URL || "http://localhost:3000";
const EVENT_ID = __ENV.EVENT_ID || "test-event-id";

const JSON_HEADERS = { "Content-Type": "application/json" };

export const options = {
  stages: [
    { duration: "10s", target: 100 },
    { duration: "10s", target: 1000 },
    { duration: "10s", target: 2000 },
    { duration: "10s", target: 3000 },
    { duration: "10s", target: 4000 },
    { duration: "10s", target: 5000 },
  ],
  thresholds: {
    http_req_failed: [
      {
        threshold: "rate<0.01",
        abortOnFail: true,
        delayAbortEval: "5s",
      },
    ],
    http_req_duration: [
      {
        threshold: "p(95)<500",
        // abortOnFail: true,
        // delayAbortEval: "5s"
      },
    ],
  },
};

// runs once before the test: log in the seeded customer
export function setup() {
  const res = http.post(
    `${BASE_URL}/api/auth/sign-in/email`,
    JSON.stringify({
      email: "testcust@loadtest.dev",
      password: "Testing123!",
    }),
    { headers: JSON_HEADERS },
  );
  if (res.status !== 200)
    throw new Error(`login failed: ${res.status} ${res.body}`);

  const cookie = Object.entries(res.cookies)
    .map(([name, c]) => `${name}=${c[0].value}`)
    .join("; ");
  return { cookie };
}

// runs repeatedly for every virtual user
export default function (data) {
  const res = http.post(
    `${BASE_URL}/bookings`,
    JSON.stringify({ eventId: EVENT_ID, quantity: 1 }),
    { headers: { ...JSON_HEADERS, Cookie: data.cookie } },
  );
  if (res.status !== 201 && __ITER === 0) console.log(res.status, res.body);
  check(res, { "booked (201)": (r) => r.status === 201 });
}
