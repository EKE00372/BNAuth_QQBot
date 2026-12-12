using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using System.Web;

namespace SmartQQTest
{
    /// <summary>
    /// 缓存相关的操作类
    /// </summary>
    public sealed class DataCache
    {
        /// <summary>
        /// 获取当前应用程序指定CacheKey的Cache值
        /// </summary>
        /// <param name="CacheKey"></param>
        /// <returns></returns>
        public static object GetCache(string CacheKey)
        {

            System.Web.Caching.Cache objCache = HttpRuntime.Cache;
            return objCache[CacheKey];

        }

        /// <summary>
        /// 设置当前应用程序指定CacheKey的Cache值
        /// </summary>
        /// <param name="CacheKey"></param>
        /// <param name="objObject"></param>
        public static void SetCache(string CacheKey, object objObject)
        {
            System.Web.Caching.Cache objCache = HttpRuntime.Cache;
            objCache.Insert(CacheKey, objObject);
        }
        /// <summary>
        /// 设置当前应用程序指定CacheKey的Cache值
        /// </summary>
        /// <param name="CacheKey">缓存键</param>
        /// <param name="objObject">缓存值</param>
        /// <param name="ExpriceDate">缓存过去时间</param>
        /// <param name="tmSpan">时间间隔</param>
        public static void SetCache(string CacheKey, object objObject, DateTime ExpriceDate, TimeSpan tmSpan)
        {
            System.Web.Caching.Cache objCache = HttpRuntime.Cache;
            if (objObject != null) objCache.Insert(CacheKey, objObject, null, ExpriceDate, tmSpan);
        }

        /// <summary>
        /// 删除当前应用程序指定CacheKey的Cache值
        /// </summary>
        /// <param name="CacheKey"></param>
        public static void DelCache(string CacheKey)
        {
            System.Web.Caching.Cache objCache = HttpRuntime.Cache;
            objCache.Remove(CacheKey);
        }
    }
}
