#import <Foundation/Foundation.h>
#import <Sparkle/Sparkle.h>
#include <node_api.h>

static SPUStandardUpdaterController *controller;

static napi_value reportError(napi_env env, const char *message) {
  napi_throw_error(env, NULL, message);
  return NULL;
}

static napi_value booleanResult(napi_env env, BOOL value) {
  napi_value result;
  if (napi_get_boolean(env, value, &result) != napi_ok) {
    return reportError(env, "Cannot read the Sparkle updater state");
  }
  return result;
}

static BOOL hasSecureConfiguration(void) {
  NSDictionary<NSString *, id> *info = NSBundle.mainBundle.infoDictionary;
  id feed = info[@"SUFeedURL"];
  id publicKey = info[@"SUPublicEDKey"];
  if (![feed isKindOfClass:NSString.class] ||
      ![publicKey isKindOfClass:NSString.class]) {
    return NO;
  }

  NSURLComponents *url = [NSURLComponents componentsWithString:feed];
  if (![url.scheme isEqualToString:@"https"] || url.host.length == 0 ||
      url.user != nil || url.password != nil || url.query != nil ||
      url.fragment != nil) {
    return NO;
  }

  NSData *key = [[NSData alloc] initWithBase64EncodedString:publicKey options:0];
  return key.length == 32 && [info[@"SUVerifyUpdateBeforeExtraction"] isEqual:@YES] &&
         [info[@"SURequireSignedFeed"] isEqual:@YES] &&
         [info[@"SUSignedFeedFailureExpirationInterval"] isEqual:@0] &&
         [info[@"SUAllowsAutomaticUpdates"] isEqual:@NO];
}

static napi_value startUpdater(napi_env env, __unused napi_callback_info info) {
  if (!NSThread.isMainThread || !hasSecureConfiguration()) {
    return reportError(env, "The Sparkle updater is not configured");
  }
  if (controller == nil) {
    SPUStandardUpdaterController *candidate =
        [[SPUStandardUpdaterController alloc] initWithStartingUpdater:NO
                                                     updaterDelegate:nil
                                                  userDriverDelegate:nil];
    if (![candidate.updater startUpdater:NULL]) {
      return reportError(env, "Cannot start the Sparkle updater");
    }
    controller = candidate;
  }
  return booleanResult(env, controller.updater.automaticallyChecksForUpdates);
}

static napi_value setAutomatic(napi_env env, napi_callback_info info) {
  if (!NSThread.isMainThread || controller == nil) {
    return reportError(env, "The Sparkle updater is not running");
  }
  size_t count = 1;
  napi_value argument;
  bool automatic;
  if (napi_get_cb_info(env, info, &count, &argument, NULL, NULL) != napi_ok ||
      count != 1 || napi_get_value_bool(env, argument, &automatic) != napi_ok) {
    return reportError(env, "Expected a Sparkle update preference");
  }

  controller.updater.automaticallyChecksForUpdates = automatic;
  return booleanResult(env, controller.updater.automaticallyChecksForUpdates);
}

static napi_value checkForUpdates(napi_env env, __unused napi_callback_info info) {
  if (!NSThread.isMainThread || controller == nil) {
    return reportError(env, "The Sparkle updater is not running");
  }
  SPUUpdater *updater = controller.updater;
  if (!updater.canCheckForUpdates) return booleanResult(env, NO);

  [updater checkForUpdates];
  return booleanResult(env, YES);
}

NAPI_MODULE_INIT() {
  const napi_property_descriptor properties[] = {
      {.utf8name = "start", .method = startUpdater, .attributes = napi_default},
      {.utf8name = "setAutomatic", .method = setAutomatic, .attributes = napi_default},
      {.utf8name = "check", .method = checkForUpdates, .attributes = napi_default},
  };
  if (napi_define_properties(env, exports, sizeof(properties) / sizeof(*properties),
                             properties) != napi_ok) {
    return reportError(env, "Cannot register the Sparkle updater");
  }
  return exports;
}
