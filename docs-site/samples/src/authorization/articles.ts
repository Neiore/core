import { ExecutionContext, Injectable } from '@nestjs/common';
import {
  AuthorizationContext,
  AuthorizationPolicy,
  ResourceLoader,
  ResourceResolver,
} from '@neiore/core';

export interface Article {
  id: string;
  authorId: string;
  published: boolean;
}

@Injectable()
export class ArticlesService {
  private readonly rows = new Map<string, Article>([
    ['1', { id: '1', authorId: 'u1', published: false }],
    ['2', { id: '2', authorId: 'u2', published: true }],
  ]);

  async findOne(id: string): Promise<Article | null> {
    return this.rows.get(id) ?? null;
  }
}

/** Turns one request value into the entity. `null` means 404. */
@Injectable()
export class ArticleLoader implements ResourceLoader {
  constructor(private readonly articles: ArticlesService) {}

  load(id: unknown) {
    return this.articles.findOne(String(id));
  }
}

/** Full control, for entities that need more than one request value. */
@Injectable()
export class DraftResolver implements ResourceResolver {
  constructor(private readonly articles: ArticlesService) {}

  resolve(context: ExecutionContext) {
    const { query } = context.switchToHttp().getRequest<{ query: { draft?: string } }>();
    return query.draft ? this.articles.findOne(query.draft) : null;
  }
}

/** Custom logic. Must return exactly `true` to allow. */
@Injectable()
export class UnpublishedPolicy implements AuthorizationPolicy {
  evaluate({ resource }: AuthorizationContext) {
    return (resource as Article | null)?.published === false;
  }
}
