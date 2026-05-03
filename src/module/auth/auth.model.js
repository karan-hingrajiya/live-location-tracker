export const buildUserDoc = ({ name, email, password, role }) => ({
  name: name.trim(),
  email,
  password,
  role: role ?? "user",
  refreshToken: null,
  createdAt: new Date(),
  updatedAt: new Date(),
});
