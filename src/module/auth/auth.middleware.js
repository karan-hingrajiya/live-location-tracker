import { getCollection } from "../../common/config/db.js";
import ApiError from "../../common/utils/api-error.js";
import { verifyAccessToken } from "../../common/utils/jwt.utils.js";
import { ObjectId } from "mongodb";

export const authenticate = async (req, res, next) => {
  let token;
  if (req.headers.authorization?.startsWith("Bearer")) {
    token = req.headers.authorization.split(" ")[1];
  }
  if (!token) throw ApiError.unauthorized("Not authenticated!");

  const decoded = verifyAccessToken(token);
  const user = await getCollection("users").findOne(
    { _id: new ObjectId(decoded.id) },
    { projection: { password: 0, refreshToken: 0 } }
  );
  if (!user) throw ApiError.notFound("User not found!");
  req.user = { id: user._id, name: user.name, email: user.email, role: user.role };
  next();
};
