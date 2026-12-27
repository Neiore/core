import { Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import {
  Authorize,
  AuthorizationService,
  CheckAbility,
  CurrentUser,
  AuthenticatedUser,
  Permissions,
  Policy,
  Resource,
  Roles,
} from '@neiore/core';
import { ArticleLoader, ArticlesService, DraftResolver, UnpublishedPolicy } from './articles';

@Controller('articles')
export class ArticlesController {
  constructor(
    private readonly articles: ArticlesService,
    private readonly authorization: AuthorizationService,
  ) {}

  @Roles('admin', 'editor') // at least one role
  @Get('dashboard')
  dashboard() {
    return 'dashboard';
  }

  @Permissions('articles.read', 'articles.export') // all permissions
  @Get('export')
  export() {
    return 'csv';
  }

  @CheckAbility({ action: 'read', subject: 'Article' })
  @Get()
  list() {
    return [];
  }

  // CASL check against the loaded article: only the author (or an admin) may update.
  @Resource({ source: 'params', property: 'id', loader: ArticleLoader })
  @Authorize({ action: 'update', subject: 'Article' })
  @Patch(':id')
  update(@Param('id') id: string) {
    return { updated: id };
  }

  // Admin, or the author of the article.
  @Resource({ source: 'params', property: 'id', loader: ArticleLoader })
  @Authorize({ anyOf: [{ role: 'admin' }, { condition: { authorId: '$user.id' } }] })
  @Delete(':id')
  remove(@Param('id') id: string) {
    return { removed: id };
  }

  @Resource({ source: 'params', property: 'id', loader: ArticleLoader })
  @Policy(UnpublishedPolicy)
  @Post(':id/publish')
  publish(@Param('id') id: string) {
    return { published: id };
  }

  // The draft is optional: without one, the role rule alone decides.
  @Resource({ resolver: DraftResolver, optional: true })
  @Authorize({ role: 'editor' })
  @Get('preview')
  preview() {
    return 'preview';
  }

  // Programmatic check inside a handler.
  @CheckAbility({ action: 'read', subject: 'Article' })
  @Post(':id/archive')
  async archive(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    const article = await this.articles.findOne(id);
    await this.authorization.assertCan(user, 'update', 'Article');
    return { archived: article?.id ?? null };
  }
}
