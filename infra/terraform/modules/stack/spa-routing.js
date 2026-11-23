// CloudFront Function (viewer request) for the React app's routes.
function handler(event) {
  var request = event.request;
  var lastPart = request.uri.substring(request.uri.lastIndexOf("/") + 1);
  if (lastPart.indexOf(".") === -1) {
    request.uri = "/index.html";
  }
  return request;
}
