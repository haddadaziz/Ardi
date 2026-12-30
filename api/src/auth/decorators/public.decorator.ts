import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'isPublic';

/** Every route requires a login, except the ones marked with this decorator. */
export const Public = () => SetMetadata(IS_PUBLIC, true);
