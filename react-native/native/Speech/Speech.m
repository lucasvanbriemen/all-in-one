#import <React/RCTBridgeModule.h>

@interface RCT_EXTERN_MODULE (Speech, NSObject)

RCT_EXTERN_METHOD(voices
                  : (NSString *)language resolver
                  : (RCTPromiseResolveBlock)resolve rejecter
                  : (RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(speak
                  : (NSString *)text options
                  : (NSDictionary *)options resolver
                  : (RCTPromiseResolveBlock)resolve rejecter
                  : (RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(stop)
RCT_EXTERN_METHOD(effect : (NSString *)name)

@end
