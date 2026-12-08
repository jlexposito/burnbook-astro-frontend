// types
import {
  type Recipe,
  type Tag,
  type Ingredient,
  type Unit,
  type LoginResult,
} from "@utils/interfaces";

// The axiosClient interceptor resolves failed requests to null
import { axiosClient, axiosClientNoIntercept } from "@utils/apiClient";

export function getRecipes(): Promise<Recipe[] | null> {
  return axiosClient.get("/recipes/");
}

export function getRecipe(id: string): Promise<Recipe | null> {
  return axiosClient.get(`/recipes/${id}/`);
}

export function getTags(): Promise<Tag[] | null> {
  return axiosClient.get(`/tags/`);
}

export function getIngredients(): Promise<Ingredient[] | null> {
  return axiosClient.get(`/ingredients/`);
}

export function getUnits(): Promise<Unit[] | null> {
  return axiosClient.get(`/units/`);
}

export function doLogin(
  username: string,
  password: string,
): Promise<LoginResult> {
  let loginData = JSON.stringify({
    username: username,
    password: password,
  });
  return axiosClientNoIntercept.post("/token/", loginData);
}
