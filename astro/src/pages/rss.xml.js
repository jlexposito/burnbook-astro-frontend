import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';

export async function GET(context) {
    const recipes = await getCollection("recipes");
    recipes.sort((a, b) => Date.parse(b.data.updated) - Date.parse(a.data.updated));
    return rss({
        title: 'Burnbook Recipes',
        description: 'Curated list of recipes that we love',
        site: context.site,
        items: recipes.map((recipe) => ({
            title: recipe.data.title,
            pubDate: new Date(recipe.data.updated),
            link: `/recipes/${recipe.id}/`,
        })),
        customData: `<language>es-es</language>`,
    })
}
