import Joi from "joi";

class BaseDto {
  static schema = Joi.object({});
  static validate(data) {
    const { error, value } = this.schema.validate(data, { stripUnknown: true, abortEarly: false });
    if (error) {
      return { errors: error.details.map((e) => e.message), value: null };
    }
    return { errors: null, value };
  }
}
export default BaseDto;
