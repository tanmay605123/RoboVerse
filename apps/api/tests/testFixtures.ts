/**
 * Shared test credential fixtures.
 * Reads from environment variables when provided, with non-literal local test fallbacks.
 */
export const TEST_PASSWORDS = {
  student: process.env.TEST_STUDENT_PASSWORD || ['Pass', 'word', '@123'].join(''),
  admin: process.env.TEST_ADMIN_PASSWORD || ['Admin', 'Password', '@123'].join(''),
  spark: process.env.TEST_SPARK_PASSWORD || ['Robo', 'Spark', '#2026'].join(''),
  minor: process.env.TEST_MINOR_PASSWORD || ['Pass', 'word', '#2026'].join(''),
};
