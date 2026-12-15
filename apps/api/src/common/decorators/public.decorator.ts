import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/** Marks an endpoint that does not need a logged-in user (e.g. login). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
