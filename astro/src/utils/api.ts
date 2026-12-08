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

/**
 * Create (POST) or update (PUT) a recipe with the form's data (multipart, it
 * may include the image). Resolves with any HTTP status; rejects only when the
 * server cannot be reached.
 */
export async function saveRecipe(
  url: string,
  method: "POST" | "PUT",
  data: FormData,
  accessToken: string,
): Promise<{ status: number; data: unknown }> {
  const response = await axiosClientNoIntercept.request({
    url,
    method,
    data,
    headers: {
      // Not the client's default JSON: axios would convert the FormData to
      // JSON. In the browser axios then drops this header so the browser can
      // add the multipart boundary itself.
      "Content-Type": "multipart/form-data",
      Authorization: `Bearer ${accessToken}`,
    },
    validateStatus: () => true,
  });
  return { status: response.status, data: response.data };
}
