export function formatDeviceLabel(device: { brandName: string; modelName: string }): string {
  const brand = device.brandName.trim();
  const model = device.modelName.trim();
  if (!brand) return model;
  if (model.toLowerCase().startsWith(brand.toLowerCase())) {
    return model;
  }
  return `${brand} ${model}`;
}
