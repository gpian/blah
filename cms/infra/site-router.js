// CloudFront Function (viewer request) for the public site.
// - extra domains such as www redirect to the main one
// - /about redirects to /about/, and /about/ serves about/index.html
// The stack replaces the two placeholders below.
var PRIMARY_HOST = "__PRIMARY_HOST__";
var REDIRECT_HOSTS = "__REDIRECT_HOSTS__".split(",");

function queryString(query) {
  var parts = [];
  Object.keys(query).forEach(function (name) {
    (query[name].multiValue || [query[name]]).forEach(function (v) {
      parts.push(v.value === "" ? name : name + "=" + v.value);
    });
  });
  return parts.length ? "?" + parts.join("&") : "";
}

function redirect(location) {
  return { statusCode: 301, statusDescription: "Moved Permanently", headers: { location: { value: location } } };
}

function handler(event) {
  var request = event.request;
  // A path starting with // would turn a relative redirect into one to another site.
  var uri = request.uri.replace(/^[/\\]+/, "/");
  var isFile = uri.lastIndexOf(".") > uri.lastIndexOf("/");
  var path = isFile || uri.endsWith("/") ? uri : uri + "/";
  var host = request.headers.host ? request.headers.host.value : "";

  if (REDIRECT_HOSTS.indexOf(host) !== -1) {
    return redirect("https://" + PRIMARY_HOST + path + queryString(request.querystring));
  }
  if (path !== request.uri) return redirect(path + queryString(request.querystring));
  request.uri = path.endsWith("/") ? path + "index.html" : path;
  return request;
}
