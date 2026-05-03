import Joi from "joi";
import BaseDto from "../../../common/dto/base.dto.js";

export class RegisterDto extends BaseDto {
  static schema = Joi.object({
    name: Joi.string().trim().min(2).required(),
    email: Joi.string().email().lowercase().trim().required(),
    password: Joi.string()
      .min(8)
      .pattern(/^(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9])[A-Za-z0-9@$!%*?&]{8,}$/)
      .required()
      .messages({ "string.pattern.base": "Password needs uppercase, lowercase and a digit" }),
    role: Joi.string().valid("admin", "user").default("user"),
  });
}

export class LoginDto extends BaseDto {
  static schema = Joi.object({
    email: Joi.string().email().lowercase().trim().required(),
    password: Joi.string().min(8).required(),
  });
}
